import { createStackNavigator, NavigationContainer } from 'nitro-ui-navigation'

import type { Routes } from './navigation'
import { DatabasesScreen } from './screens/DatabasesScreen'
import { PairScreen } from './screens/PairScreen'
import { RowScreen } from './screens/RowScreen'
import { RowsScreen } from './screens/RowsScreen'
import { SettingsScreen } from './screens/SettingsScreen'
import { SchemasSheet, SortSheet } from './screens/Sheets'
import { TablesScreen } from './screens/TablesScreen'
import { usePairing } from './state/pairing'

const Stack = createStackNavigator<Routes>()

/**
 * Unpaired, the app is the pairing screen alone. Paired, it is the stack
 * Databases → Tables → Rows → Row. Changing pairing swaps the screen set and
 * the navigator moves to the first screen of the new set.
 */
export function App() {
  const paired = usePairing() !== null
  return (
    <NavigationContainer>
      <Stack.Navigator>
        {paired ? (
          <>
            <Stack.Screen name="Databases" component={DatabasesScreen} options={{ headerShown: false, title: 'Databases' }} />
            <Stack.Screen name="Tables" component={TablesScreen} options={({ route }) => ({ title: route.params.name })} />
            <Stack.Screen name="Rows" component={RowsScreen} options={({ route }) => ({ title: route.params.table })} />
            <Stack.Screen name="Row" component={RowScreen} options={({ route }) => ({ title: route.params.title })} />
            <Stack.Screen name="Schemas" component={SchemasSheet} options={{ title: 'Schema', presentation: 'modal', sheetAllowedDetents: [0.5, 1], sheetGrabberVisible: true }} />
            <Stack.Screen name="Sort" component={SortSheet} options={{ title: 'Sort', presentation: 'modal', sheetAllowedDetents: [0.5, 1], sheetGrabberVisible: true }} />
            <Stack.Screen name="Settings" component={SettingsScreen} options={{ title: 'Settings' }} />
          </>
        ) : (
          <Stack.Screen name="Pair" component={PairScreen} options={{ headerShown: false }} />
        )}
      </Stack.Navigator>
    </NavigationContainer>
  )
}
