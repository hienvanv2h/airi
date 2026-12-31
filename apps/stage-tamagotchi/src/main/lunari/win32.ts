/**
 * The calls to Windows that Electron does not offer, through koffi.
 *
 * koffi loads with the first call, not with the app, and only on Windows: a computer where it does not load loses the
 * feature that asked, and nothing else.
 */
import type { BrowserWindow, Rectangle } from 'electron'

import { pid, platform } from 'node:process'

/** Places of `SetWindowPos` in the order of the windows. */
const HWND_BOTTOM = 1
const HWND_TOPMOST = -1
const HWND_NOTOPMOST = -2
const SWP_NOSIZE = 0x0001
const SWP_NOMOVE = 0x0002
const SWP_NOACTIVATE = 0x0010
const GW_HWNDNEXT = 2
const GW_HWNDPREV = 3

const GWL_STYLE = -16
const GWL_EXSTYLE = -20
const WS_CAPTION = 0x00C00000
const WS_THICKFRAME = 0x00040000
const WS_EX_TOPMOST = 0x00000008
const WS_EX_TRANSPARENT = 0x00000020
const WS_EX_TOOLWINDOW = 0x00000080
const WS_EX_LAYERED = 0x00080000
const WS_EX_NOACTIVATE = 0x08000000
/** The frame as drawn; `GetWindowRect` counts an invisible border in. */
const DWMWA_EXTENDED_FRAME_BOUNDS = 9
/** Set for a window that is there but not shown, as on another virtual desktop. */
const DWMWA_CLOAKED = 14

const EVENT_SYSTEM_FOREGROUND = 0x0003
const EVENT_SYSTEM_MINIMIZESTART = 0x0016
const EVENT_OBJECT_DESTROY = 0x8001
const EVENT_OBJECT_HIDE = 0x8003
const EVENT_OBJECT_LOCATIONCHANGE = 0x800B
const OBJID_WINDOW = 0

/** A window of an app, in device pixels. Its title is never read. */
export interface SystemWindow {
  handle: number
  frame: Rectangle
  maximized: boolean
  /** Without a title bar or an edge to drag, as an app in full screen. */
  frameless: boolean
}

async function load() {
  const { default: koffi } = await import('koffi')
  const user32 = koffi.load('user32.dll')
  const dwmapi = koffi.load('dwmapi.dll')
  // The prototypes below name these types.
  koffi.struct('LunariRect', { left: 'int32', top: 'int32', right: 'int32', bottom: 'int32' })
  koffi.proto('bool __stdcall LunariEnumProc(intptr window, intptr param)')
  const eventProc = koffi.proto('void __stdcall LunariEventProc(intptr hook, uint32 event, intptr window, int32 object, int32 child, uint32 thread, uint32 time)')

  const setWindowPos = user32.func('bool __stdcall SetWindowPos(intptr window, intptr after, int x, int y, int width, int height, uint32 flags)')
  const enumWindows = user32.func('bool __stdcall EnumWindows(LunariEnumProc *callback, intptr param)')
  const isWindowVisible = user32.func('bool __stdcall IsWindowVisible(intptr window)')
  const isIconic = user32.func('bool __stdcall IsIconic(intptr window)')
  const isZoomed = user32.func('bool __stdcall IsZoomed(intptr window)')
  const getWindowLong = user32.func('int32 __stdcall GetWindowLongW(intptr window, int index)')
  const getWindow = user32.func('intptr __stdcall GetWindow(intptr window, uint32 which)')
  const getProcess = user32.func('uint32 __stdcall GetWindowThreadProcessId(intptr window, _Out_ uint32 *process)')
  const setWinEventHook = user32.func('intptr __stdcall SetWinEventHook(uint32 first, uint32 last, intptr module, LunariEventProc *callback, uint32 process, uint32 thread, uint32 flags)')
  const unhookWinEvent = user32.func('bool __stdcall UnhookWinEvent(intptr hook)')
  const dwmGetRect = dwmapi.func('int32 __stdcall DwmGetWindowAttribute(intptr window, uint32 which, _Out_ LunariRect *value, uint32 size)')
  const dwmGetInt = dwmapi.func('int32 __stdcall DwmGetWindowAttribute(intptr window, uint32 which, _Out_ uint32 *value, uint32 size)')

  function isCloaked(handle: number) {
    const out = [0]
    dwmGetInt(handle, DWMWA_CLOAKED, out, 4)
    return out[0] !== 0
  }

  function isShown(handle: number) {
    return isWindowVisible(handle) && !isIconic(handle) && !isCloaked(handle)
  }

  function processOf(handle: number) {
    const out = [0]
    getProcess(handle, out)
    return out[0]
  }

  function hasFrame(handle: number) {
    const style = getWindowLong(handle, GWL_STYLE)
    return (style & WS_CAPTION) === WS_CAPTION || (style & WS_THICKFRAME) !== 0
  }

  /** The window as it is now, or undefined once it is closed, minimized or hidden. */
  function read(handle: number): SystemWindow | undefined {
    const out = { left: 0, top: 0, right: 0, bottom: 0 }
    if (!isShown(handle) || dwmGetRect(handle, DWMWA_EXTENDED_FRAME_BOUNDS, out, 16) !== 0)
      return undefined
    const frame = { x: out.left, y: out.top, width: out.right - out.left, height: out.bottom - out.top }
    return frame.width > 0 && frame.height > 0 ? { handle, frame, maximized: isZoomed(handle), frameless: !hasFrame(handle) } : undefined
  }

  /**
   * Whether it is the window of an app: no menu, tooltip, overlay or taskbar. Without a frame it can still be one, but
   * then none that stays on top, as what a screenshot tool lays over the screen.
   */
  function isAppWindow(handle: number) {
    const no = WS_EX_TOOLWINDOW | WS_EX_TRANSPARENT | (hasFrame(handle) ? 0 : WS_EX_TOPMOST | WS_EX_LAYERED | WS_EX_NOACTIVATE)
    return (getWindowLong(handle, GWL_EXSTYLE) & no) === 0
  }

  return {
    read,

    /** Puts a window under all others, without focus. A window that was on top of the others is not any more. */
    sendToBottom(window: BrowserWindow): boolean {
      return setWindowPos(handleOf(window), HWND_BOTTOM, 0, 0, 0, 0, SWP_NOSIZE | SWP_NOMOVE | SWP_NOACTIVATE)
    },

    /** The windows of the other apps that show now, front to back. */
    appWindows(): SystemWindow[] {
      const handles: number[] = []
      enumWindows((handle: number | bigint) => {
        handles.push(Number(handle))
        return true
      }, 0)
      return handles.flatMap(handle => isWindowVisible(handle) && isAppWindow(handle) && processOf(handle) !== pid ? read(handle) ?? [] : [])
    },

    /** Whether the window shows on the desktop the user is on. */
    isOnDesktop(window: BrowserWindow) {
      return !isCloaked(handleOf(window))
    },

    /** Puts a window right in front of another, without focus, if it is behind it. */
    keepInFrontOf(window: BrowserWindow, handle: number) {
      const own = handleOf(window)
      const between: number[] = []
      for (let at = Number(getWindow(handle, GW_HWNDPREV)); at; at = Number(getWindow(at, GW_HWNDPREV))) {
        if (at === own)
          return
        between.push(at)
      }
      const putAfter = (after: number) => setWindowPos(own, after, 0, 0, 0, 0, SWP_NOSIZE | SWP_NOMOVE | SWP_NOACTIVATE)
      for (const after of between) {
        // After a window that stays on top, it would have to stay on top too.
        if ((getWindowLong(after, GWL_EXSTYLE) & WS_EX_TOPMOST) !== 0)
          break
        // Windows refuses a place after a window that runs as administrator, as Task Manager and its hidden helpers.
        if (putAfter(after))
          return
      }
      // HWND_TOP does nothing for a program in the background, though it reports success.
      if (putAfter(HWND_TOPMOST))
        putAfter(HWND_NOTOPMOST)
    },

    /**
     * Puts a window behind another, without focus, if it is in front of it. It stays in front of a third one.
     *
     * @returns Whether it is behind it now.
     */
    keepBehind(window: BrowserWindow, front: number, back: number): boolean {
      const own = handleOf(window)
      let at = Number(getWindow(own, GW_HWNDNEXT))
      while (at && at !== front)
        at = Number(getWindow(at, GW_HWNDNEXT))
      // As in `keepInFrontOf`, Windows may refuse a place, but not the next one.
      for (; at && at !== back; at = Number(getWindow(at, GW_HWNDNEXT))) {
        if (setWindowPos(own, at, 0, 0, 0, 0, SWP_NOSIZE | SWP_NOMOVE | SWP_NOACTIVATE))
          return true
      }
      return at !== back
    },

    /**
     * Follows a window by the events of Windows, which come within a few milliseconds.
     *
     * @param handle - The window.
     * @param onChange - It moved, or it is closed, minimized or hidden.
     * @param onForeground - Any window came to the front.
     * @returns Stops it.
     */
    watch(handle: number, onChange: () => void, onForeground: () => void) {
      const callback = koffi.register((_hook: unknown, event: number, changed: number | bigint, object: number) => {
        if (event === EVENT_SYSTEM_FOREGROUND)
          onForeground()
        else if (object === OBJID_WINDOW && Number(changed) === handle)
          onChange()
      }, koffi.pointer(eventProc))
      const owner = processOf(handle)
      const hooks = [
        [EVENT_OBJECT_LOCATIONCHANGE, EVENT_OBJECT_LOCATIONCHANGE, owner],
        [EVENT_OBJECT_DESTROY, EVENT_OBJECT_HIDE, owner],
        [EVENT_SYSTEM_MINIMIZESTART, EVENT_SYSTEM_MINIMIZESTART, owner],
        [EVENT_SYSTEM_FOREGROUND, EVENT_SYSTEM_FOREGROUND, 0],
      ].map(([first, last, from]) => setWinEventHook(first, last, 0, callback, from, 0, 0))
      return () => {
        hooks.forEach(hook => hook && unhookWinEvent(hook))
        // Not from inside its own call: a change may be what ends the watch.
        setImmediate(() => koffi.unregister(callback))
      }
    },
  }
}

function handleOf(window: BrowserWindow) {
  const handle = window.getNativeWindowHandle()
  return handle.length === 8 ? Number(handle.readBigInt64LE()) : handle.readInt32LE()
}

export type Win32 = Awaited<ReturnType<typeof load>>

let loaded: ReturnType<typeof load> | undefined

/** The calls to Windows, or undefined on another system. Rejects when koffi does not load. */
export async function win32(): Promise<Win32 | undefined> {
  if (platform !== 'win32')
    return undefined
  loaded ??= load()
  return loaded
}
