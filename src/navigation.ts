import { useNavigation } from 'nitro-ui-navigation'
import type { StackNavigationProp } from 'nitro-ui-navigation'

export type Routes = {
  Pair: undefined
  Databases: undefined
  Tables: { connectionId: string; name: string }
  Schemas: { connectionId: string }
  Rows: { connectionId: string; schema: string; table: string }
  Sort: { tableKey: string }
  Row: { rowKey: string; title: string }
  Settings: undefined
}

export type Nav = StackNavigationProp<Routes>

export function useNav(): Nav {
  return useNavigation<Nav>()
}

export type ScreenProps<K extends keyof Routes> = { readonly route: { readonly params: Routes[K] } }
