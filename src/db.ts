import Dexie, { type Table } from 'dexie'

export type Guest = { id: string; name: string; tableId: number; arrived: boolean; updatedAt: string; pendingSync?: boolean }
export type EventTable = { id: number; name: string }
class SerenaDB extends Dexie {
  guests!: Table<Guest, string>
  eventTablesTable!: Table<EventTable, number>
  constructor() {
    super('serena-graduation')
    this.version(1).stores({ guests: 'id, name, tableId, arrived, pendingSync', eventTablesTable: 'id' })
  }
}
export const db = new SerenaDB()
export const eventTables: EventTable[] = [
  { id: 1, name: 'Climatogeografia' }, { id: 2, name: 'Pedogeografia' },
  { id: 3, name: 'Geologia' }, { id: 4, name: 'Geomorfologia' },
  { id: 5, name: 'Hidrogeografia' }, { id: 6, name: 'Biogeografia' },
  { id: 7, name: 'Sociologia do Turismo' }, { id: 8, name: 'Turismo' }
]
const initial: Array<[string, number]> = [
  ['Padrinhos (nomes por confirmar)', 1], ['Servos (nomes por confirmar)', 2],
  ...['Élcia Bulle','Nera Gomes','Tima Laine','Jéssica Nhampossa Nhantumbo','Jotacia Joita','Chadinha','Benivalda Nhantumbo','Marcela Tivane','Filomena Cuna','Rihana Mirna'].map(n => [n,3] as [string,number]),
  ...['Marlene Matola','Martins Chauque','Ernesto Tsêco','Paulo Tembe','Esmênia Chirindza','Serena','Fátima Massicame','Emília Matsinhe','Virgínia Murrengue','Inácio'].map(n => [n,4] as [string,number]),
  ...['Avó Helena','Tio Pagito e esposa','Tio Mateus e tio Papaito','Tio Honório e esposa','Tio Valabdas e esposa','T. Nádia','T. Da Rosa'].map(n => [n,5] as [string,number]),
  ...['Tia Rossina','Tia Leonor China','Artimiza Boa','Tia Dulce','Tia Luísa Rodrigues','Tia Lina','Tia Verônica'].map(n => [n,6] as [string,number]),
  ...['Luísa Massingue','Arlete do Belizário','Célia Nhamphanze','Isaura Chirindza','Jojó Chirindza','Tininha Chirindza','Graça','Cecy','Joana'].map(n => [n,7] as [string,number]),
  ...['Tia mãezinha','Tia Zefa','Tia Hortência','T. Amélia','T. Joana','V. Laurinda','V. Elisa','(nome por confirmar)'].map(n => [n,8] as [string,number])
]
export async function seedDatabase() {
  await db.eventTablesTable.bulkPut(eventTables)
  if (await db.guests.count() === 0) {
    await db.guests.bulkAdd(initial.map(([name, tableId]) => ({
      id: crypto.randomUUID(), name, tableId, arrived: false, updatedAt: new Date().toISOString(), pendingSync: false
    })))
  }
}