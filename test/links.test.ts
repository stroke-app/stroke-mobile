import { expect, test } from 'bun:test'

import { parseLink } from '../src/lib/links'

const id = 'APKoDabcdefghijk'
const room = 'r'.repeat(22)
const key = 'k'.repeat(43)

test('reads pair links from strokedb pair and the desktop', () => {
  const l = parseLink(`https://stroke.click/pair#v=1&host=${id}&room=${room}&key=${key}&name=My+Mac%20mini`)
  expect(l).toEqual({ type: 'pair', origin: 'https://stroke.click', hostId: id, room, key, name: 'My Mac mini' })
  expect(parseLink(`https://stroke.click/pair#v=2&host=${id}&room=${room}&key=${key}`)).toBeNull()
  expect(parseLink(`https://stroke.click/pair#v=1&host=${id}&room=short&key=${key}`)).toBeNull()
})

test('reads sign-in links, with and without the transfer key', () => {
  expect(parseLink(`https://stroke.click/link#c=${key}&t=${key}`)).toEqual({ type: 'link', origin: 'https://stroke.click', code: key, transferKey: key })
  expect(parseLink(`https://stroke.click/link#c=${key}`)).toEqual({ type: 'link', origin: 'https://stroke.click', code: key, transferKey: null })
})

test('refuses other sites, schemes and junk', () => {
  expect(parseLink(`https://evil.example/pair#v=1&host=${id}&room=${room}&key=${key}`)).toBeNull()
  expect(parseLink(`https://stroke.click.evil.example/link#c=${key}`)).toBeNull()
  expect(parseLink(`http://stroke.click/link#c=${key}`)).toBeNull()
  expect(parseLink('hello')).toBeNull()
  expect(parseLink(`https://stroke.click/link?c=${key}`)).toBeNull()
})
