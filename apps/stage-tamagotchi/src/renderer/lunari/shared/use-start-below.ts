/* eslint-disable no-restricted-globals -- lunari settings stay in local storage, see `settings.ts` */
import { useLogg } from '@guiiai/logg'
import { useElectronEventaInvoke } from '@proj-airi/electron-vueuse'
import { useSettings } from '@proj-airi/stage-ui/stores/settings'
import { storeToRefs } from 'pinia'
import { nextTick, onMounted } from 'vue'

import { lunariCoreLowerWindow, lunariCoreStartsBelow } from '../../../shared/lunari/core'

/** Set while the pin is off only because of a start under the others. */
const PIN_TO_RETURN = 'lunari/start-below/pinned'

/**
 * Puts the stage window under all others once the app starts, when it was started for that; see `start-below.ts` of the
 * main process. The pin goes off with it, as the menu shows it, and the user can pin her again from there. AIRI keeps the
 * pin from one start to the next, so the next normal start gives it back.
 */
export function useStartBelow() {
  const log = useLogg('lunari:start-below').useGlobalConfig()
  const { alwaysOnTop } = storeToRefs(useSettings())
  const startsBelow = useElectronEventaInvoke(lunariCoreStartsBelow)
  const lower = useElectronEventaInvoke(lunariCoreLowerWindow)

  onMounted(async () => {
    try {
      if (!await startsBelow()) {
        if (localStorage.getItem(PIN_TO_RETURN))
          alwaysOnTop.value = true
        localStorage.removeItem(PIN_TO_RETURN)
        return
      }
      if (alwaysOnTop.value)
        localStorage.setItem(PIN_TO_RETURN, 'true')
      alwaysOnTop.value = false
      // The page tells the main process of the pin on the next tick. A window that loses its pin comes to the front of
      // the ones without, so it goes down only after that.
      await nextTick()
      await lower()
    }
    catch (error) {
      log.withError(error).warn('could not put the window under the others')
    }
  })
}
