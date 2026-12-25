import { ref } from 'vue'

/**
 * Whether a lunari module hides the islands of the stage window, such as the controls at its bottom.
 *
 * The stage page adds it to the `v-show` of those islands. The desktop companion hides them, and shows them for a few
 * seconds after a click on the character.
 */
export const lunariStageUiHidden = ref(false)

/**
 * Whether a lunari module lets the clicks on the empty parts of the stage window through to the apps below, as if the
 * window were pinned on top.
 *
 * Upstream does that only for a pinned window or with Auto Hide, since an unpinned window that lets a click through
 * sinks behind the app it activates. A desktop companion stands on the desktop, so sinking is what it should do. The
 * band along the edges of the window, kept for resizing, lets the clicks through too.
 */
export const lunariStageClickThrough = ref(false)

/**
 * Whether a lunari module has locked the size of the stage window, so the border that marks a resize edge stays hidden.
 * The main process locks the size itself; this only tells the page.
 */
export const lunariStageResizeLocked = ref(false)
