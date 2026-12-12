import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Search, Users, CheckCircle2, Wifi, WifiOff, Download, RotateCw, LogIn, LogOut, Armchair, Cloud, CloudOff } from 'lucide-react'
import { createClient, type User } from '@supabase/supabase-js'
import { db, eventTables, type Guest } from './db'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined
const supabaseKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined
const supabase = supabaseUrl && supabaseKey ? createClient(supabaseUrl, supabaseKey, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } }) : null

type View = 'consulta' | 'recepcao' | 'gestao'
type Profile = { role: 'admin' | 'reception'; display_name: string | null }

export default function App() {
  const [view, setView] = useState<View>('consulta')
  const [query, setQuery] = useState('')
  const [guests, setGuests] = useState<Guest[]>([])
  const [online, setOnline] = useState(navigator.onLine)
  const [user, setUser] = useState<User | null>(null)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [authLoading, setAuthLoading] = useState(false)
  const [newName, setNewName] = useState('')
  const [newTable, setNewTable] = useState(3)
  const [notice, setNotice] = useState('')
  const [cloudBusy, setCloudBusy] = useState(false)
  const [testingServer, setTestingServer] = useState(false)
  const syncLock = useRef(false)

  const refreshLocal = useCallback(async () => setGuests(await db.guests.orderBy('name').toArray()), [])
  const cacheRemote = useCallback(async () => {
    if (!supabase || !navigator.onLine) return
    const { data, error } = await supabase.from('guests').select('id,name,table_id,arrived,updated_at').order('name')
    if (error) throw error
    const remote = (data ?? []).map((g: any) => ({ id: g.id, name: g.name, tableId: g.table_id, arrived: g.arrived, updatedAt: g.updated_at, pendingSync: false } as Guest))
    await db.transaction('rw', db.guests, async () => {
      const pending = await db.guests.filter(g => g.pendingSync === true).toArray()
      const merged = remote.map(remoteGuest => {
        const localPending = pending.find(p => p.id === remoteGuest.id)
        return localPending?.arrived
          ? { ...remoteGuest, arrived: true, pendingSync: true }
          : remoteGuest
      })
      const pendingOnly = pending.filter(p => !remote.some(r => r.id === p.id))
      await db.guests.clear()
      await db.guests.bulkPut([...merged, ...pendingOnly])
    })
    await refreshLocal()
  }, [refreshLocal])

  const syncPendingArrivals = useCallback(async () => {
    if (!supabase || !navigator.onLine || syncLock.current) return
    syncLock.current = true
    try {
      const pending = await db.guests.filter(g => g.pendingSync === true && g.arrived).toArray()
      for (const guest of pending) {
        const { error } = await supabase.rpc('confirm_guest_arrival', { p_guest_id: guest.id })
        if (!error) await db.guests.update(guest.id, { pendingSync: false })
      }
    } finally {
      syncLock.current = false
    }
  }, [])

  const loadProfile = useCallback(async (currentUser: User | null) => {
    setUser(currentUser)
    if (!currentUser || !supabase) { setProfile(null); return }
    try {
      await syncPendingArrivals()
      await cacheRemote()
    } catch {
      await refreshLocal()
      setNotice('Sem ligação ao servidor. A usar os dados guardados neste dispositivo.')
    }
    const { data, error } = await supabase.from('profiles').select('role,display_name').eq('user_id', currentUser.id).single()
    if (error) {
      setProfile(null)
      if (error.code === 'PGRST116') {
        setNotice('A conta iniciou sessão, mas não tem perfil registado. A gestão fica bloqueada.')
      } else {
        setNotice('Não foi possível validar o perfil por falha de comunicação com o servidor. Host: ' + new URL(supabaseUrl!).host + '. ' + error.message)
      }
      return
    }
    if (!data || !['admin', 'reception'].includes(data.role)) {
      setProfile(null)
      setNotice('O perfil da conta não tem uma função válida. A gestão fica bloqueada.')
      return
    }
    setProfile(data as Profile)
  }, [cacheRemote, refreshLocal, syncPendingArrivals])

  useEffect(() => {
    refreshLocal()
    if (supabase) {
      supabase.auth.getSession().then(({ data }) => loadProfile(data.session?.user ?? null))
      const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => { void loadProfile(session?.user ?? null) })
      return () => listener.subscription.unsubscribe()
    }
  }, [refreshLocal, loadProfile])

  useEffect(() => {
    const on = () => { setOnline(true); if (user) void syncPendingArrivals().then(() => cacheRemote()).catch(() => setNotice('A sincronização será tentada novamente.')) }
    const off = () => setOnline(false)
    window.addEventListener('online', on); window.addEventListener('offline', off)
    return () => { window.removeEventListener('online', on); window.removeEventListener('offline', off) }
  }, [user, syncPendingArrivals, cacheRemote])

  const testServer = async () => {
    if (!supabase || !supabaseUrl) { setNotice('Configuração Supabase em falta.'); return }
    setTestingServer(true)
    const host = new URL(supabaseUrl).host
    try {
      const { error } = await supabase.from('event_tables').select('id').limit(1)
      if (error) setNotice('Servidor respondeu, mas a consulta de teste falhou. Host: ' + host + '. ' + error.message)
      else setNotice('Ligação ao Supabase confirmada. Host: ' + host + '. A leitura de teste funcionou.')
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      setNotice('Falha de comunicação com o Supabase. Host: ' + host + '. ' + message)
    } finally {
      setTestingServer(false)
    }
  }

  const filtered = useMemo(() => {
    const q = query.trim().toLocaleLowerCase('pt')
    return q ? guests.filter(g => g.name.toLocaleLowerCase('pt').includes(q)) : []
  }, [guests, query])
  const signIn = async () => {
    if (!supabase) { setNotice('Configuração Supabase em falta no ambiente de produção.'); return }
    setAuthLoading(true)
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
    setAuthLoading(false)
    if (error) setNotice('Não foi possível iniciar sessão. Verifique o email e a palavra-passe.')
    else { setPassword(''); setNotice('Sessão iniciada.') }
  }
  const signOut = async () => { if (supabase) await supabase.auth.signOut(); setProfile(null); setUser(null); setNotice('Sessão terminada.') }

  const confirmArrival = async (guest: Guest) => {
    if (!user) { setNotice('Inicie sessão num dispositivo de recepção para confirmar entradas.'); return }
    if (guest.arrived) return
    if (online && supabase) {
      const { error } = await supabase.rpc('confirm_guest_arrival', { p_guest_id: guest.id })
      if (error) { setNotice('Não foi possível confirmar no servidor: ' + error.message); return }
      await db.guests.update(guest.id, { arrived: true, updatedAt: new Date().toISOString(), pendingSync: false })
      setNotice('Entrada confirmada e sincronizada.')
    } else {
      await db.guests.update(guest.id, { arrived: true, updatedAt: new Date().toISOString(), pendingSync: true })
      setNotice('Entrada guardada offline. Será sincronizada quando a ligação regressar.')
    }
    await refreshLocal()
  }

  const addGuest = async () => {
    const name = newName.trim()
    if (!name || name.length < 2 || name.length > 120 || !supabase || !user || profile?.role !== 'admin') return
    setCloudBusy(true)
    const { error } = await supabase.rpc('admin_upsert_guest', { p_id: null, p_name: name, p_table_id: newTable })
    setCloudBusy(false)
    if (error) { setNotice('Não foi possível adicionar: ' + error.message); return }
    setNewName(''); await cacheRemote(); setNotice('Convidado adicionado e sincronizado.')
  }

  const changeTable = async (guest: Guest, tableId: number) => {
    if (!supabase || profile?.role !== 'admin' || !online) { setNotice('A gestão de convidados exige sessão de administrador e ligação à internet.'); return }
    const { error } = await supabase.rpc('admin_upsert_guest', { p_id: guest.id, p_name: guest.name, p_table_id: tableId })
    if (error) { setNotice('Não foi possível alterar a mesa: ' + error.message); return }
    await cacheRemote()
  }
  const deleteGuest = async (guest: Guest) => {
    if (!supabase || profile?.role !== 'admin' || !online) return
    if (!confirm('Remover este registo?')) return
    const { error } = await supabase.rpc('admin_delete_guest', { p_id: guest.id })
    if (error) { setNotice('Não foi possível remover: ' + error.message); return }
    await cacheRemote(); setNotice('Convidado removido.')
  }
  const exportCsv = () => {
    const rows = [['Nome','Mesa','Designação','Entrada'], ...guests.map(g => [g.name, String(g.tableId), eventTables.find(t => t.id === g.tableId)?.name ?? '', g.arrived ? 'Sim' : 'Não'])]
    const csv = '\uFEFF' + rows.map(row => row.map(v => '"' + v.replace(/"/g,'""') + '"').join(';')).join('\n')
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
    const a = document.createElement('a'); a.href = url; a.download = 'convidados-serena.csv'; a.click(); URL.revokeObjectURL(url)
  }
  const tableName = (id: number) => eventTables.find(t => t.id === id)?.name ?? 'Mesa não identificada'
  const totalArrived = guests.filter(g => g.arrived).length

  return <main className="app-shell">
    <header className="hero">
      <div className="cap">✦</div><p className="eyebrow">CELEBRAÇÃO ACADÉMICA</p>
      <h1>Graduação da <span>Serena</span></h1>
      <p className="subtitle">Consulta de convidados e organização das mesas</p>
      <div className="connection">{online ? <Wifi size={15}/> : <WifiOff size={15}/>} {online ? 'Ligação disponível' : 'Modo offline'} <i/> {guests.length} registos guardados <i/> {user ? <Cloud size={14}/> : <CloudOff size={14}/>} {user ? 'Sessão activa' : 'Consulta local'}</div>
    </header>
    <nav className="tabs">
      <button className={view === 'consulta' ? 'active' : ''} onClick={() => {setView('consulta');setQuery('')}}><Search size={17}/> Consultar</button>
      <button className={view === 'recepcao' ? 'active' : ''} onClick={() => {setView('recepcao');setQuery('')}}><CheckCircle2 size={17}/> Recepção</button>
      <button className={view === 'gestao' ? 'active' : ''} onClick={() => {setView('gestao');setQuery('')}}><Users size={17}/> Gestão</button>
    </nav>
    <section className="content">
      {view === 'consulta' && <>
        <div className="section-heading"><h2>Encontre a sua mesa</h2><p>Escreva o seu nome para consultar a mesa atribuída.</p></div>
        <div className="searchbox"><Search size={20}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Pesquisar pelo seu nome..." aria-label="Pesquisar convidado"/></div>
        {query.trim() && <div className="results">{filtered.length ? filtered.map(g=><article className="guest-card" key={g.id}><div><small>CONVIDADO</small><h3>{g.name}</h3></div><div className="table-pill"><Armchair size={18}/><strong>Mesa {g.tableId}</strong><span>{tableName(g.tableId)}</span></div></article>) : <p className="empty">Nenhum convidado encontrado. Confirme a grafia do nome com a recepção.</p>}</div>}
        {!query.trim() && <div className="hint"><Search size={24}/><span>Comece por escrever o seu nome.</span></div>}
      </>}
      {view === 'recepcao' && <>
        <div className="section-heading"><h2>Controlo de entrada</h2><p>Pesquise o convidado e confirme a sua chegada.</p></div>
        <div className="stats"><div><strong>{guests.length}</strong><span>Registos</span></div><div><strong>{totalArrived}</strong><span>Entradas</span></div><div><strong>{guests.length-totalArrived}</strong><span>Pendentes</span></div></div>
        <button className="management-actions" disabled={testingServer} onClick={() => void testServer()}>{testingServer ? 'A testar servidor…' : 'Testar ligação ao servidor'}</button>
        <div className="searchbox"><Search size={20}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Nome do convidado..." aria-label="Pesquisar para recepção"/></div>
        {query.trim() && <div className="results">{filtered.map(g=><article className="guest-card" key={g.id}><div><small>{g.arrived ? 'ENTRADA CONFIRMADA' : 'AGUARDA ENTRADA'}</small><h3>{g.name}</h3><p>Mesa {g.tableId} · {tableName(g.tableId)}</p></div><button className={g.arrived ? 'arrived-btn' : 'check-btn'} disabled={g.arrived} onClick={() => void confirmArrival(g)}>{g.arrived ? <CheckCircle2 size={16}/> : <LogIn size={16}/>} {g.arrived ? 'Já entrou' : 'Confirmar'}</button></article>)}</div>}
      </>}
      {view === 'gestao' && <>
        {!user || profile?.role !== 'admin' ? <div className="admin-lock"><h2>Gestão reservada</h2><p>Entre com uma conta de administrador para gerir os convidados.</p>{user ? <><p>Sessão iniciada como {profile?.role === 'admin' ? 'administrador' : 'recepção'}.</p><button className="primary" onClick={()=>void signOut()}>Terminar sessão</button></> : <><input type="email" autoComplete="username" value={email} onChange={e=>setEmail(e.target.value)} placeholder="Email da conta"/><input type="password" autoComplete="current-password" value={password} onChange={e=>setPassword(e.target.value)} placeholder="Palavra-passe"/><button className="primary" disabled={authLoading} onClick={()=>void signIn()}>{authLoading ? 'A entrar…' : 'Entrar'}</button></>}</div> : <><div className="section-heading"><h2>Gestão de convidados</h2><p>Administrador autenticado · alterações sincronizadas com a nuvem.</p></div><div className="form-row"><input value={newName} onChange={e=>setNewName(e.target.value)} maxLength={120} placeholder="Nome do convidado"/><select value={newTable} onChange={e=>setNewTable(Number(e.target.value))}>{eventTables.map(t=><option key={t.id} value={t.id}>Mesa {t.id}</option>)}</select><button className="primary" disabled={cloudBusy || !online} onClick={()=>void addGuest()}>{cloudBusy ? 'A guardar…' : 'Adicionar'}</button></div><div className="management-actions"><button onClick={exportCsv}><Download size={16}/> Exportar CSV</button><button onClick={()=>void cacheRemote().catch(()=>setNotice('Falha ao actualizar dados.'))}><RotateCw size={16}/> Actualizar</button><button onClick={()=>void signOut()}><LogOut size={16}/> Sair</button></div><div className="guest-list">{guests.map(g=><div key={g.id} className="list-row"><span>{g.name}</span><select value={g.tableId} disabled={!online} onChange={e=>void changeTable(g,Number(e.target.value))}>{eventTables.map(t=><option value={t.id} key={t.id}>Mesa {t.id}</option>)}</select><button className="delete" disabled={!online} onClick={()=>void deleteGuest(g)}>Remover</button></div>)}</div></>}
      </>}
      {notice && <div className="notice" role="status">{notice}<button onClick={()=>setNotice('')}>Fechar</button></div>}
    </section>
    <footer><span>✦ SERENA</span><span>Organização da graduação</span></footer>
  </main>
}
