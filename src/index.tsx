import { registerApp } from 'nitro-ui-renderer'

import { App } from './App'
import { startPlatform } from './lib/lifecycle'

startPlatform()
registerApp(App)
