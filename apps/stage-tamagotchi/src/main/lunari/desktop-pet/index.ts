import type { createContext, ElectronMainEmitOptions } from '@moeru/eventa/adapters/electron/main'

import type { ScenarioPack } from '../../../shared/lunari/desktop-pet-pack'
import type { PetMotion } from './motion'
import type { WindowEdges } from './window-edges'

import { randomUUID } from 'node:crypto'
import { readFile, stat, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

import { useLogg } from '@guiiai/logg'
import { defineInvokeHandler } from '@moeru/eventa'
import { app, BrowserWindow, dialog, shell } from 'electron'

import { desktopPetComeDown, desktopPetEnterCompanion, desktopPetExitCompanion, desktopPetFlies, desktopPetGrabEnd, desktopPetGrabStart, desktopPetMoveGrab, desktopPetOpenGuide, desktopPetSetBodyBounds, desktopPetStateChanged, desktopPetStopWalk, desktopPetWalk } from '../../../shared/lunari/desktop-pet'
import {
  desktopPetPacksCreate,
  desktopPetPacksDuplicate,
  desktopPetPacksExport,
  desktopPetPacksImportCommit,
  desktopPetPacksImportPick,
  desktopPetPacksList,
  desktopPetPacksListFiles,
  desktopPetPacksRead,
  desktopPetPacksReadFile,
  desktopPetPacksRemove,
  desktopPetPacksRemoveFile,
  desktopPetPacksRename,
  desktopPetPacksSave,
  desktopPetPacksWriteFile,
  PACK_ARCHIVE_EXTENSION,
  PACK_MAX_ARCHIVE_BYTES,
} from '../../../shared/lunari/desktop-pet-pack'
import { createWindowContext, requireMainFrameSender } from '../../libs/electron/window-context'
import { win32 } from '../win32'
import { createCompanionWindow } from './companion-window'
import { createGuide } from './guide'
import { createPetMotion } from './motion'
import { readArchive } from './pack-archive'
import { createPackStore } from './packs'
import { createWindowEdges } from './window-edges'
import { createWorkAreaClip } from './work-area-clip'

/**
 * Serves the desktop companion: the main process moves the window of the stage that the user drags.
 *
 * The renderer asks through `context`, which hears every window. Each window that asks gets its own motion and its own
 * context for the state events, both dropped when the window closes.
 */
export function setupDesktopPet(context: ReturnType<typeof createContext>['context'], dataDir: string) {
  const log = useLogg('lunari:desktop-pet').useGlobalConfig()
  const motions = new Map<number, PetMotion>()
  const companion = createCompanionWindow(join(dataDir, 'desktop-pet', 'window-before-companion.json'))
  const clips = new Map<number, ReturnType<typeof createWorkAreaClip>>()

  function clipOf(window: BrowserWindow) {
    const existing = clips.get(window.id)
    if (existing)
      return existing
    const id = window.id
    const clip = createWorkAreaClip(window)
    clips.set(id, clip)
    window.once('closed', () => {
      clip.dispose()
      clips.delete(id)
    })
    return clip
  }

  function windowOf(options?: Partial<ElectronMainEmitOptions>) {
    return BrowserWindow.fromWebContents(requireMainFrameSender(options)) ?? undefined
  }

  function motionOf(options?: Partial<ElectronMainEmitOptions>): PetMotion | undefined {
    const sender = requireMainFrameSender(options)
    const existing = motions.get(sender.id)
    if (existing)
      return existing
    const window = windowOf(options)
    if (!window)
      return undefined

    const { context: windowContext } = createWindowContext(window)
    let edges: WindowEdges | undefined
    win32()
      .then(system => edges = system && createWindowEdges(window, system))
      .catch(error => log.withError(error).warn('could not read the windows of other apps: she will not sit on them'))
    const motion = createPetMotion(window, (change) => {
      void windowContext.emit(desktopPetStateChanged, change)
    }, (flight) => {
      void windowContext.emit(desktopPetFlies, flight)
    }, () => edges)
    motions.set(sender.id, motion)
    window.once('closed', () => {
      motion.dispose()
      motions.delete(sender.id)
    })
    return motion
  }

  defineInvokeHandler(context, desktopPetSetBodyBounds, (bounds, options) => {
    motionOf(options)?.setBodyBounds(bounds)
  })
  defineInvokeHandler(context, desktopPetEnterCompanion, async (size, options) => {
    const window = windowOf(options)
    if (!window)
      return
    await companion.enter(window, size)
    clipOf(window).enable()
  })
  defineInvokeHandler(context, desktopPetExitCompanion, async (_, options) => {
    const window = windowOf(options)
    if (!window)
      return
    clipOf(window).disable()
    motions.get(requireMainFrameSender(options).id)?.stop()
    await companion.exit(window)
  })
  defineInvokeHandler(context, desktopPetGrabStart, ({ zone, arm }, options) => {
    const started = motionOf(options)?.grabStart(arm) ?? false
    log.debug(`grab ${zone}: ${started ? 'started' : 'refused'}`)
  })
  defineInvokeHandler(context, desktopPetMoveGrab, (point, options) => {
    motionOf(options)?.moveGrab(point)
  })
  defineInvokeHandler(context, desktopPetGrabEnd, (release, options) => {
    motionOf(options)?.grabEnd(release)
  })
  defineInvokeHandler(context, desktopPetComeDown, (_, options) => motionOf(options)?.comeDown() ?? false)
  defineInvokeHandler(context, desktopPetWalk, (walk, options) => motionOf(options)?.walk(walk) ?? false)
  defineInvokeHandler(context, desktopPetStopWalk, (stop, options) => {
    motionOf(options)?.stopWalk(stop)
  })

  const guide = createGuide(url => shell.openExternal(url))
  defineInvokeHandler(context, desktopPetOpenGuide, ({ language }) => guide.open(language))

  // === Scenario packs ===

  const packs = createPackStore(join(dataDir, 'desktop-pet', 'packs'))
  defineInvokeHandler(context, desktopPetPacksList, () => packs.list())
  defineInvokeHandler(context, desktopPetPacksRead, ({ id }) => packs.read(id))
  defineInvokeHandler(context, desktopPetPacksSave, ({ scenario }) => packs.save(scenario))
  defineInvokeHandler(context, desktopPetPacksCreate, ({ idBase, scenario }) => packs.create(idBase, scenario))
  defineInvokeHandler(context, desktopPetPacksDuplicate, ({ id, name }) => packs.duplicate(id, name))
  defineInvokeHandler(context, desktopPetPacksRemove, ({ id }) => packs.remove(id))
  defineInvokeHandler(context, desktopPetPacksReadFile, ({ id, path }) => packs.readFile(id, path))
  defineInvokeHandler(context, desktopPetPacksWriteFile, ({ id, path, data }) => packs.writeFile(id, path, data))
  defineInvokeHandler(context, desktopPetPacksListFiles, ({ id, folder }) => packs.listFiles(id, folder))
  defineInvokeHandler(context, desktopPetPacksRemoveFile, ({ id, path }) => packs.removeFile(id, path))
  defineInvokeHandler(context, desktopPetPacksRename, ({ id, newId }) => packs.rename(id, newId))

  // === Pack files ===

  const archiveFilters = [{ name: 'Lunari pack', extensions: [PACK_ARCHIVE_EXTENSION] }]
  /** The pack file picked last and checked, until it is written or dropped. One at a time. */
  let pendingImport: { token: string, pack: ScenarioPack, files: Map<string, Uint8Array> } | undefined

  function ownerOf(options?: Parameters<typeof requireMainFrameSender>[0]) {
    const owner = BrowserWindow.fromWebContents(requireMainFrameSender(options))
    if (!owner)
      throw new Error('the window that asked is gone')
    return owner
  }

  defineInvokeHandler(context, desktopPetPacksExport, async ({ id }, options) => {
    const owner = ownerOf(options)
    const pack = await packs.read(id)
    const selection = await dialog.showSaveDialog(owner, {
      defaultPath: join(app.getPath('downloads'), `${pack.id}.${PACK_ARCHIVE_EXTENSION}`),
      filters: archiveFilters,
    })
    if (selection.canceled || !selection.filePath)
      return { status: 'cancelled' as const }
    await writeFile(selection.filePath, await packs.exportArchive(id))
    log.log(`exported pack ${id} to ${selection.filePath}`)
    return { status: 'saved' as const, path: selection.filePath }
  })

  defineInvokeHandler(context, desktopPetPacksImportPick, async (_, options) => {
    const owner = ownerOf(options)
    const selection = await dialog.showOpenDialog(owner, { properties: ['openFile'], filters: archiveFilters })
    const path = selection.filePaths[0]
    if (selection.canceled || !path)
      return { status: 'cancelled' as const }
    // A zip is never larger than what it unpacks to, give or take its headers.
    if ((await stat(path)).size > PACK_MAX_ARCHIVE_BYTES + 1024 * 1024)
      return { status: 'invalid' as const, issues: ['the file is larger than 50 MB'] }
    const read = await readArchive(new Uint8Array(await readFile(path)))
    if ('issues' in read) {
      log.warn(`refused the pack file ${path}: ${read.issues.join('; ')}`)
      return { status: 'invalid' as const, issues: read.issues }
    }
    const token = randomUUID()
    pendingImport = { token, ...read }
    const lines = Object.values(read.pack.triggers).flatMap(trigger => trigger?.lines ?? [])
    const existing = await packs.list()
    return {
      status: 'ready' as const,
      token,
      id: read.pack.id,
      name: read.pack.name,
      language: read.pack.language,
      lines: lines.length,
      voices: lines.filter(line => line.voice).length,
      exists: existing.some(pack => pack.id === read.pack.id),
    }
  })

  defineInvokeHandler(context, desktopPetPacksImportCommit, async ({ token, mode }) => {
    const pending = pendingImport
    if (!pending || pending.token !== token)
      throw new Error('this pack file is no longer waiting: pick it again')
    pendingImport = undefined
    if (mode === 'drop')
      return undefined
    const id = await packs.importArchive(pending.pack, pending.files, mode)
    log.log(`imported pack ${pending.pack.id} as ${id} (${mode})`)
    return id
  })

  return {
    dispose() {
      guide.dispose()
      for (const motion of motions.values())
        motion.dispose()
      motions.clear()
      for (const clip of clips.values())
        clip.dispose()
      clips.clear()
    },
  }
}
