import { useEffect, useMemo, useState } from 'react'
import { Search, Users, CheckCircle2, Wifi, WifiOff, Download, RotateCw, LogIn, LogOut, Armchair } from 'lucide-react'
import { db, eventTables, type Guest } from './db'

type View = 'consulta' | 'recepcao' | 'gestao'
export default function App() {
  const [view, setView] = useState<View>('consulta')
  const [query, setQuery] = useState('')
  const [guests, setGuests] = useState<Guest[]>([])
  const [online, setOnline] = useState(navigator.onLine)
  const [adminOpen, setAdminOpen] = useState(false)
  const [adminPin, setAdminPin] = useState('')
  const [newName, setNewName] = useState('')
  const [newTable, setNewTable] = useState(3)
  const [notice, setNotice] = useState('')
  const refresh = async () => setGuests(await db.guests.orderBy('name').toArray())
  useEffect(() => {
    refresh()
    const on = () => setOnline(true), off = () => setOnline(false)
    window.addEventListener('online', on); window.addEventListener('offline', off)
    return () => { window.removeEventListener('online', on); window.removeEventListener('offline', off) }
  }, [])
  const filtered = useMemo(() => {
    const q = query.trim().toLocaleLowerCase('pt')
    return q ? guests.filter(g => g.name.toLocaleLowerCase('pt').includes(q)) : []
  }, [guests, query])
  const confirmArrival = async (guest: Guest) => {
    await db.guests.update(guest.id, { arrived: true, updatedAt: new Date().toISOString(), pendingSync: true })
    await refresh()
    setNotice('Entrada registada neste dispositivo.')
  }
  const addGuest = async () => {
    const name = newName.trim()
    if (!name) return
    await db.guests.add({ id: crypto.randomUUID(), name, tableId: newTable, arrived: false, updatedAt: new Date().toISOString(), pendingSync: true })
    setNewName(''); await refresh(); setNotice('Convidado adicionado localmente.')
  }
  const exportCsv = () => {
    const rows = [['Nome','Mesa','Designação','Entrada'], ...guests.map(g => [g.name, String(g.tableId), eventTables.find(t => t.id === g.tableId)?.name ?? '', g.arrived ? 'Sim' : 'Não'])]
    const csv = '\uFEFF' + rows.map(row => row.map(v => '"' + v.replaceAll('"','""') + '"').join(';')).join('\n')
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
      <div className="connection">{online ? <Wifi size={15}/> : <WifiOff size={15}/>} {online ? 'Ligação disponível' : 'Modo offline'} <i/> {guests.length} registos neste dispositivo</div>
    </header>
    <nav className="tabs">
      <button className={view === 'consulta' ? 'active' : ''} onClick={() => {setView('consulta');setQuery('')}}><Search size={17}/> Consultar</button>
      <button className={view === 'recepcao' ? 'active' : ''} onClick={() => {setView('recepcao');setQuery('')}}><CheckCircle2 size={17}/> Recepção</button>
      <button className={view === 'gestao' ? 'active' : ''} onClick={() => {setAdminOpen(true);setView('gestao')}}><Users size={17}/> Gestão</button>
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
        <div className="searchbox"><Search size={20}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Nome do convidado..." aria-label="Pesquisar para recepção"/></div>
        {query.trim() && (
          <div className="results">
            {filtered.map((g) => (
              <article className="guest-card" key={g.id}>
                <div>
                  <small>{g.arrived ? 'ENTRADA CONFIRMADA' : 'AGUARDA ENTRADA'}</small>
                  <h3>{g.name}</h3>
                  <p>Mesa {g.tableId} · {tableName(g.tableId)}</p>
                </div>
                <button
                  className={g.arrived ? 'arrived-btn' : 'check-btn'}
                  disabled={g.arrived}
                  onClick={() => confirmArrival(g)}
                >
                  {g.arrived ? <CheckCircle2 size={16} /> : <LogIn size={16} />}
                  {g.arrived ? 'Já entrou' : 'Confirmar'}
                </button>
              </article>
            ))}
          </div>
        )}
      </>}
      {view === 'gestao' && <>
        {!adminOpen || (adminOpen && adminPin !== 'serena-local-admin') ? <div className="admin-lock"><h2>Acesso à gestão</h2><p>Área reservada aos responsáveis.</p><input type="password" value={adminPin} onChange={e=>setAdminPin(e.target.value)} placeholder="Código local de demonstração"/><button className="primary" onClick={()=>{if(adminPin==='serena-local-admin')setNotice('Acesso local de demonstração. Configure autenticação antes de publicar.');else setNotice('Código incorrecto.')}}>Entrar</button><small>Pré-visualização local: código temporário <b>serena-local-admin</b>. Não publicar com este código.</small></div> : <><div className="section-heading"><h2>Gestão de convidados</h2><p>Adicione convidados e atribua uma mesa.</p></div><div className="form-row"><input value={newName} onChange={e=>setNewName(e.target.value)} placeholder="Nome do convidado"/><select value={newTable} onChange={e=>setNewTable(Number(e.target.value))}>{eventTables.map(t=><option key={t.id} value={t.id}>Mesa {t.id}</option>)}</select><button className="primary" onClick={addGuest}>Adicionar</button></div><div className="management-actions"><button onClick={exportCsv}><Download size={16}/> Exportar CSV</button><button onClick={refresh}><RotateCw size={16}/> Actualizar</button></div><div className="guest-list">{guests.map(g=><div key={g.id} className="list-row"><span>{g.name}</span><select value={g.tableId} onChange={async e=>{await db.guests.update(g.id,{tableId:Number(e.target.value),updatedAt:new Date().toISOString(),pendingSync:true});refresh()}}>{eventTables.map(t=><option value={t.id} key={t.id}>Mesa {t.id}</option>)}</select><button className="delete" onClick={async()=>{if(confirm('Remover este registo?')){await db.guests.delete(g.id);refresh()}}}>Remover</button></div>)}</div></>}
      </>}
      {notice && <div className="notice" role="status">{notice}<button onClick={()=>setNotice('')}>Fechar</button></div>}
    </section>
    <footer><span>✦ SERENA</span><span>Organização da graduação</span></footer>
  </main>
}