/**
 * Typed in-memory Supabase service client. Later tests reuse it instead of
 * hand-rolled query doubles.
 */

import type { createServiceClient } from '@isreadyai/supabase'

type TServiceClient = Awaited<ReturnType<typeof createServiceClient>>

/** Plain row stored by the in-memory Supabase fake. */
export type TFakeRow = Record<string, unknown>

/** Seeded rows keyed by table name. */
export type TFakeTables = Record<string, TFakeRow[]>

/** First operation of a recorded fake query. */
export type TFakeOp = 'select' | 'insert' | 'update' | 'upsert' | 'delete'

/** One filter chained on a fake query. */
export interface IFakeFilter {
  kind: 'eq' | 'neq' | 'in' | 'is' | 'not' | 'lte' | 'or'
  column: string
  value: unknown
}

/** One query the fake recorded, including filters in call order. */
export interface IFakeCall {
  table: string
  op: TFakeOp
  values?: unknown
  filters: IFakeFilter[]
}

/** Seed rows and per-table error messages for the fake client. */
export interface IFakeOptions {
  tables?: TFakeTables
  errors?: Record<string, string>
}

/** Fake service client plus the tables and calls tests inspect. */
export interface IFakeSupabase {
  client: TServiceClient
  tables: TFakeTables
  calls: IFakeCall[]
}

interface IFakeError {
  message: string
  code: string
}

interface IFakeResult {
  data: TFakeRow[] | TFakeRow | null
  error: IFakeError | null
}

interface IOrdering {
  column: string
  ascending: boolean
}

type TResultMode = 'many' | 'maybe' | 'one'

const PGRST116: IFakeError = {
  message: 'JSON object requested, multiple (or no) rows returned',
  code: 'PGRST116',
}

function isRow(value: unknown): value is TFakeRow {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function cloneRow(row: TFakeRow): TFakeRow {
  return structuredClone(row)
}

function asRows(values: unknown): TFakeRow[] {
  const list = Array.isArray(values) ? values : [values]
  return list.map((value) => {
    if (!isRow(value)) {
      throw new Error('fake-supabase: write values must be objects')
    }
    return cloneRow(value)
  })
}

function parseColumns(columns: string | undefined): string[] | null {
  if (columns === undefined) {
    return null
  }
  const trimmed = columns.trim()
  if (trimmed === '' || trimmed === '*') {
    return null
  }
  return trimmed
    .split(',')
    .map((part) => part.trim())
    .filter((part) => part.length > 0)
}

function project(row: TFakeRow, columns: string[] | null): TFakeRow {
  if (columns === null) {
    return cloneRow(row)
  }
  const projected: TFakeRow = {}
  for (const column of columns) {
    if (column in row) {
      const value = row[column]
      projected[column] = value === undefined ? undefined : structuredClone(value)
    }
  }
  return projected
}

function compareDefined(left: unknown, right: unknown): number {
  if (typeof left === 'number' && typeof right === 'number') {
    if (left === right) {
      return 0
    }
    return left < right ? -1 : 1
  }
  if (typeof left === 'string' && typeof right === 'string') {
    if (left === right) {
      return 0
    }
    return left < right ? -1 : 1
  }
  if (typeof left === 'boolean' && typeof right === 'boolean') {
    if (left === right) {
      return 0
    }
    return left ? 1 : -1
  }
  const leftText = String(left)
  const rightText = String(right)
  if (leftText === rightText) {
    return 0
  }
  return leftText < rightText ? -1 : 1
}

function compareRows(left: TFakeRow, right: TFakeRow, ordering: IOrdering): number {
  const leftValue = left[ordering.column]
  const rightValue = right[ordering.column]
  const leftMissing = leftValue === null || leftValue === undefined
  const rightMissing = rightValue === null || rightValue === undefined
  if (leftMissing && rightMissing) {
    return 0
  }
  if (leftMissing) {
    return 1
  }
  if (rightMissing) {
    return -1
  }
  const compared = compareDefined(leftValue, rightValue)
  return ordering.ascending ? compared : -compared
}

type TOrOperator = 'is' | 'eq' | 'lte'

interface IOrTerm {
  column: string
  operator: TOrOperator
  value: string
}

function matchesLte(cell: unknown, value: unknown): boolean {
  if (typeof cell === 'string' && typeof value === 'string') {
    return cell <= value
  }
  if (typeof cell === 'number' && typeof value === 'number') {
    return cell <= value
  }
  return false
}

function matchesIs(cell: unknown, value: unknown): boolean {
  if (value === null) {
    return cell === null || cell === undefined
  }
  return cell === value
}

function matchesNot(cell: unknown, value: unknown, notOperator: string | undefined): boolean {
  if (notOperator === 'is' && value === null) {
    return cell !== null && cell !== undefined
  }
  if (notOperator === 'eq') {
    return cell !== value
  }
  throw new Error('fake-supabase: unsupported not operator')
}

function parseOrTerm(term: string): IOrTerm {
  const firstDot = term.indexOf('.')
  const secondDot = firstDot === -1 ? -1 : term.indexOf('.', firstDot + 1)
  if (firstDot <= 0 || secondDot <= firstDot + 1) {
    throw new Error('fake-supabase: unsupported or term')
  }
  const column = term.slice(0, firstDot)
  const operator = term.slice(firstDot + 1, secondDot)
  const value = term.slice(secondDot + 1)
  if (operator === 'is') {
    if (value !== 'null') {
      throw new Error('fake-supabase: unsupported or term')
    }
    return { column, operator: 'is', value }
  }
  if (operator === 'eq' || operator === 'lte') {
    if (value.length === 0) {
      throw new Error('fake-supabase: unsupported or term')
    }
    return { column, operator, value }
  }
  throw new Error('fake-supabase: unsupported or term')
}

function parseOrExpression(expression: string): IOrTerm[] {
  if (expression.length === 0) {
    throw new Error('fake-supabase: unsupported or term')
  }
  return expression.split(',').map((term) => parseOrTerm(term))
}

function matchesOrTerm(row: TFakeRow, term: IOrTerm): boolean {
  const cell = row[term.column]
  if (term.operator === 'is') {
    return matchesIs(cell, null)
  }
  if (cell === null || cell === undefined) {
    return false
  }
  if (term.operator === 'eq') {
    return cell === term.value
  }
  return matchesLte(cell, term.value)
}

function matchesOr(row: TFakeRow, expression: unknown): boolean {
  if (typeof expression !== 'string') {
    throw new Error('fake-supabase: unsupported or term')
  }
  return parseOrExpression(expression).some((term) => matchesOrTerm(row, term))
}

function matchesFilter(
  row: TFakeRow,
  filter: IFakeFilter,
  notOperator: string | undefined,
): boolean {
  switch (filter.kind) {
    case 'eq':
      return row[filter.column] === filter.value
    case 'neq':
      return row[filter.column] !== filter.value
    case 'in':
      return Array.isArray(filter.value) && filter.value.includes(row[filter.column])
    case 'is':
      return matchesIs(row[filter.column], filter.value)
    case 'lte':
      return matchesLte(row[filter.column], filter.value)
    case 'or':
      return matchesOr(row, filter.value)
    case 'not':
      return matchesNot(row[filter.column], filter.value, notOperator)
    default: {
      const unreachable: never = filter.kind
      throw new Error(`fake-supabase: unsupported filter ${String(unreachable)}`)
    }
  }
}

class FakeQuery {
  private op: TFakeOp | null = null
  private readonly filters: IFakeFilter[] = []
  private readonly notOperators: string[] = []
  private values: unknown
  private columns: string[] | null = null
  private ordering: IOrdering | null = null
  private limitCount: number | null = null
  private returning = false
  private conflict: string | undefined
  private mode: TResultMode = 'many'
  private call: IFakeCall | null = null
  private cached: IFakeResult | null = null

  constructor(
    private readonly table: string,
    private readonly tables: TFakeTables,
    private readonly calls: IFakeCall[],
    private readonly errors: Record<string, string>,
  ) {}

  select(columns?: string): this {
    if (this.op === null) {
      this.begin('select')
    }
    this.returning = true
    this.columns = parseColumns(columns)
    return this
  }

  insert(values: unknown): this {
    this.begin('insert', values)
    return this
  }

  update(values: unknown): this {
    this.begin('update', values)
    return this
  }

  upsert(values: unknown, options?: { onConflict?: string }): this {
    this.begin('upsert', values)
    this.conflict = options?.onConflict
    return this
  }

  delete(): this {
    this.begin('delete')
    return this
  }

  eq(column: string, value: unknown): this {
    this.pushFilter({ kind: 'eq', column, value })
    return this
  }

  neq(column: string, value: unknown): this {
    this.pushFilter({ kind: 'neq', column, value })
    return this
  }

  in(column: string, value: unknown): this {
    this.pushFilter({ kind: 'in', column, value })
    return this
  }

  is(column: string, value: unknown): this {
    this.pushFilter({ kind: 'is', column, value })
    return this
  }

  lte(column: string, value: unknown): this {
    this.pushFilter({ kind: 'lte', column, value })
    return this
  }

  or(expression: string): this {
    parseOrExpression(expression)
    this.pushFilter({ kind: 'or', column: '', value: expression })
    return this
  }

  not(column: string, operator: string, value: unknown): this {
    if (operator !== 'eq' && !(operator === 'is' && value === null)) {
      throw new Error('fake-supabase: unsupported not operator')
    }
    this.pushFilter({ kind: 'not', column, value })
    this.notOperators.push(operator)
    return this
  }

  order(column: string, options?: { ascending?: boolean }): this {
    this.requireOperation()
    this.ordering = { column, ascending: options?.ascending ?? true }
    return this
  }

  limit(count: number): this {
    this.requireOperation()
    this.limitCount = count
    return this
  }

  maybeSingle(): Promise<IFakeResult> {
    this.mode = 'maybe'
    return this.promise()
  }

  single(): Promise<IFakeResult> {
    this.mode = 'one'
    return this.promise()
  }

  // oxlint-disable-next-line unicorn/no-thenable -- Supabase builders are awaitable
  then<TResult1 = IFakeResult, TResult2 = never>(
    onfulfilled?: ((value: IFakeResult) => TResult1 | PromiseLike<TResult1>) | null,
    onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null,
  ): Promise<TResult1 | TResult2> {
    return this.promise().then(onfulfilled, onrejected)
  }

  private begin(op: TFakeOp, values?: unknown): void {
    if (this.call !== null) {
      throw new Error('fake-supabase: query already has an operation')
    }
    this.op = op
    if (values !== undefined) {
      this.values = values
    }
    const call: IFakeCall = { table: this.table, op, filters: this.filters }
    if (values !== undefined) {
      call.values = values
    }
    this.call = call
    this.calls.push(call)
  }

  private requireOperation(): void {
    if (this.op === null) {
      throw new Error('fake-supabase: filter before operation')
    }
  }

  private pushFilter(filter: IFakeFilter): void {
    this.requireOperation()
    this.filters.push(filter)
  }

  private promise(): Promise<IFakeResult> {
    return Promise.resolve().then(() => this.execute())
  }

  private execute(): IFakeResult {
    this.cached ??= this.run()
    return this.cached
  }

  private run(): IFakeResult {
    const failure = this.errors[this.table]
    if (failure !== undefined) {
      return { data: null, error: { message: failure, code: 'FAKE' } }
    }
    if (this.op === null) {
      throw new Error('fake-supabase: query has no operation')
    }
    if (this.op === 'select') {
      return this.finish(this.readRows())
    }
    const affected = this.writeRows()
    if (!this.returning) {
      return { data: null, error: null }
    }
    return this.finish(affected.map((row) => project(row, this.columns)))
  }

  private finish(rows: TFakeRow[]): IFakeResult {
    if (this.mode === 'many') {
      return { data: rows, error: null }
    }
    if (rows.length === 1) {
      return { data: rows[0] ?? null, error: null }
    }
    if (this.mode === 'maybe' && rows.length === 0) {
      return { data: null, error: null }
    }
    return { data: null, error: { ...PGRST116 } }
  }

  private readRows(): TFakeRow[] {
    const stored = this.tables[this.table] ?? []
    let rows = stored.filter((row) => this.rowMatches(row))
    if (this.ordering !== null) {
      const ordering = this.ordering
      rows.sort((left, right) => compareRows(left, right, ordering))
    }
    if (this.limitCount !== null) {
      rows = rows.slice(0, this.limitCount)
    }
    return rows.map((row) => project(row, this.columns))
  }

  private writeRows(): TFakeRow[] {
    if (this.op === 'insert') {
      const rows = asRows(this.values)
      this.storedRows().push(...rows)
      return rows
    }
    if (this.op === 'update') {
      return this.applyUpdate()
    }
    if (this.op === 'delete') {
      return this.applyDelete()
    }
    return this.applyUpsert()
  }

  private applyUpdate(): TFakeRow[] {
    if (!isRow(this.values)) {
      throw new Error('fake-supabase: write values must be objects')
    }
    const patch = cloneRow(this.values)
    const affected: TFakeRow[] = []
    for (const row of this.storedRows()) {
      if (!this.rowMatches(row)) {
        continue
      }
      Object.assign(row, patch)
      affected.push(row)
    }
    return affected
  }

  private applyDelete(): TFakeRow[] {
    const kept: TFakeRow[] = []
    const affected: TFakeRow[] = []
    for (const row of this.storedRows()) {
      if (this.rowMatches(row)) {
        affected.push(row)
      } else {
        kept.push(row)
      }
    }
    this.tables[this.table] = kept
    return affected
  }

  private applyUpsert(): TFakeRow[] {
    const incoming = asRows(this.values)
    const keys = (this.conflict ?? '')
      .split(',')
      .map((part) => part.trim())
      .filter((part) => part.length > 0)
    const stored = this.storedRows()
    const affected: TFakeRow[] = []
    for (const row of incoming) {
      const match =
        keys.length === 0
          ? undefined
          : stored.find((existing) => keys.every((key) => existing[key] === row[key]))
      if (match === undefined) {
        stored.push(row)
        affected.push(row)
      } else {
        Object.assign(match, row)
        affected.push(match)
      }
    }
    return affected
  }

  private storedRows(): TFakeRow[] {
    const existing = this.tables[this.table]
    if (existing !== undefined) {
      return existing
    }
    const created: TFakeRow[] = []
    this.tables[this.table] = created
    return created
  }

  private rowMatches(row: TFakeRow): boolean {
    let notIndex = 0
    for (const filter of this.filters) {
      let notOperator: string | undefined
      if (filter.kind === 'not') {
        notOperator = this.notOperators[notIndex]
        notIndex += 1
      }
      if (!matchesFilter(row, filter, notOperator)) {
        return false
      }
    }
    return true
  }
}

/** In-memory service client whose tables and calls later tests can assert on. */
export function createFakeSupabase(options?: IFakeOptions): IFakeSupabase {
  const tables = structuredClone(options?.tables ?? {})
  const calls: IFakeCall[] = []
  const errors = options?.errors ?? {}
  return {
    tables,
    calls,
    // Cast once: the fake implements only the query surface tests call, not the full generated client.
    client: {
      from: (table: string): FakeQuery => new FakeQuery(table, tables, calls, errors),
    } as unknown as TServiceClient,
  }
}
