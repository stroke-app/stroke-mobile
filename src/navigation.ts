import { useNavigation } from 'nitro-ui-navigation'
import type { StackNavigationProp } from 'nitro-ui-navigation'

export type Routes = {
  Welcome: undefined
  SignIn: undefined
  Unlock: undefined
  Hosts: undefined
  Connections: { hostId: string; name: string }
  Tables: { hostId: string; connectionId: string; name: string; engine?: string }
  Schemas: { browseKey: string }
  Rows: { hostId: string; connectionId: string; schema: string; table: string; engine?: string }
  Sort: { tableKey: string }
  Columns: { tableKey: string }
  Row: { rowKey: string; title: string }
  Query: { hostId: string; connectionId: string; name: string }
  Settings: undefined
}

export type Nav = StackNavigationProp<Routes>

export function useNav(): Nav {
  return useNavigation<Nav>()
}

export type ScreenProps<K extends keyof Routes> = { readonly route: { readonly params: Routes[K] } }
