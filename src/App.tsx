import { useState } from 'react'
import { createStackNavigator, NavigationContainer } from 'nitro-ui-navigation'

import type { Routes } from './navigation'
import { ConnectionsScreen } from './screens/ConnectionsScreen'
import { HostsScreen } from './screens/HostsScreen'
import { QueryScreen } from './screens/QueryScreen'
import { RowScreen } from './screens/RowScreen'
import { RowsScreen } from './screens/RowsScreen'
import { SettingsScreen } from './screens/SettingsScreen'
import { ColumnsSheet, SchemasSheet, SortSheet } from './screens/Sheets'
import { SignInScreen } from './screens/SignInScreen'
import { TablesScreen } from './screens/TablesScreen'
import { UnlockScreen } from './screens/UnlockScreen'
import { WelcomeScreen } from './screens/WelcomeScreen'
import { useAccount } from './state/account'
import { getHost, useHosts } from './state/hosts'
import { getLastRoutes, rememberStack } from './state/last'
import { markTransition } from './ui/Pressable'

const Stack = createStackNavigator<Routes>()

/** The host list, with the screens open last time on top of it when their host is still here. */
function restoredState() {
  const kept = getLastRoutes().filter((r) => getHost(r.params.hostId) !== null)
  return { index: kept.length, routes: [{ name: 'Hosts' as const }, ...kept] }
}

type StackState = { readonly routes: readonly { readonly name: string; readonly params?: unknown }[] }

function onStateChange(state: StackState | undefined) {
  markTransition()
  if (state !== undefined && state.routes[0]?.name === 'Hosts') rememberStack(state.routes)
}

/**
 * With no account and no hosts, the app is the welcome screen and the ways in
 * (sign in, scan). After that it is Hosts → Connections → Tables → Rows → Row,
 * with SQL, settings and the sheets on the side. Changing set moves the
 * navigator to the first screen of the new one.
 */
export function App() {
  const acct = useAccount()
  const hosts = useHosts()
  const [initialState] = useState(restoredState)
  const welcome = acct === null && hosts.length === 0
  return (
    // Keyed by set: the native stack keeps its current route when that screen
    // leaves the tree, so pairing from Welcome stayed on Welcome until a relaunch.
    // A new key mounts the other set from its first screen.
    <NavigationContainer key={welcome ? 'welcome' : 'app'} initialState={welcome ? undefined : initialState} onStateChange={onStateChange as never}>
      <Stack.Navigator>
        {welcome ? (
          <>
            <Stack.Screen name="Welcome" component={WelcomeScreen} options={{ headerShown: false }} />
            <Stack.Screen name="SignIn" component={SignInScreen} options={{ title: 'Sign in' }} />
          </>
        ) : (
          <>
            <Stack.Screen name="Hosts" component={HostsScreen} options={{ headerShown: false, title: 'Stroke' }} />
            <Stack.Screen name="Connections" component={ConnectionsScreen} options={({ route }) => ({ title: route.params.name })} />
            <Stack.Screen name="Tables" component={TablesScreen} options={({ route }) => ({ title: route.params.name })} />
            <Stack.Screen name="Rows" component={RowsScreen} options={({ route }) => ({ title: route.params.table })} />
            <Stack.Screen name="Row" component={RowScreen} options={({ route }) => ({ title: route.params.title })} />
            <Stack.Screen name="Query" component={QueryScreen} options={({ route }) => ({ title: `SQL · ${route.params.name}` })} />
            <Stack.Screen name="Schemas" component={SchemasSheet} options={{ title: 'Schema', presentation: 'modal', sheetAllowedDetents: [0.5, 1], sheetGrabberVisible: true }} />
            <Stack.Screen name="Sort" component={SortSheet} options={{ title: 'Sort', presentation: 'modal', sheetAllowedDetents: [0.5, 1], sheetGrabberVisible: true }} />
            <Stack.Screen name="Columns" component={ColumnsSheet} options={{ title: 'Card columns', presentation: 'modal', sheetAllowedDetents: [0.5, 1], sheetGrabberVisible: true }} />
            <Stack.Screen name="Settings" component={SettingsScreen} options={{ title: 'Settings' }} />
            <Stack.Screen name="SignIn" component={SignInScreen} options={{ title: 'Sign in' }} />
            <Stack.Screen name="Unlock" component={UnlockScreen} options={{ title: 'Unlock' }} />
          </>
        )}
      </Stack.Navigator>
    </NavigationContainer>
  )
}
