import { describe, expect, test } from 'bun:test'

import type { Column } from '../src/api/types'
import { dialectOf, searchWhere } from '../src/lib/search'

const col = (name: string, type: string, primaryKey = false): Column => ({ name, type, nullable: true, primaryKey })
const cols = [col('id', 'INTEGER', true), col('name', 'TEXT'), col('email', 'varchar(255)'), col('total', 'REAL'), col('data', 'jsonb')]

describe('searchWhere', () => {
  test('empty term searches nothing', () => {
    expect(searchWhere('sqlite', '  ', cols)).toBe('')
  })

  test('sqlite: text columns, double-quoted, LIKE', () => {
    expect(searchWhere('sqlite', 'ava', cols)).toBe(`"name" LIKE '%ava%' OR "email" LIKE '%ava%'`)
  })

  test('postgres asks for case-insensitive matching', () => {
    expect(searchWhere('postgres', 'Ava', cols)).toBe(`"name"::text ILIKE '%Ava%' OR "email"::text ILIKE '%Ava%'`)
  })

  test('mysql quotes with backticks and escapes backslashes', () => {
    expect(searchWhere('mysql', 'a\\b', [col('na`me', 'varchar(10)')])).toBe("`na``me` LIKE '%a\\\\b%'")
  })

  test('quotes in the term cannot end the literal', () => {
    expect(searchWhere('sqlite', "o'brien", [col('name', 'TEXT')])).toBe(`"name" LIKE '%o''brien%'`)
  })

  test('a number also matches number columns exactly', () => {
    expect(searchWhere('sqlite', '42', cols)).toBe(`"id" = 42 OR "name" LIKE '%42%' OR "email" LIKE '%42%' OR "total" = 42`)
  })

  test('no searchable column matches nothing, not everything', () => {
    expect(searchWhere('sqlite', 'x', [col('data', 'jsonb')])).toBe('1 = 0')
  })

  test('unknown engines use the standard dialect', () => {
    expect(dialectOf(undefined)).toBe('generic')
    expect(dialectOf('MariaDB')).toBe('mysql')
    expect(dialectOf('cockroachdb')).toBe('postgres')
  })
})
