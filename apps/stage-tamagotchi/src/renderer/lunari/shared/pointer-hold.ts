import { ref } from 'vue'

/**
 * Whether a lunari module holds the pointer, such as during a drag of the character.
 *
 * The stage page keeps the window interactive while it is `true`. Otherwise a pose change under the cursor could make
 * the pixel there read as transparent, the window would turn click-through, and the release of the drag would go to
 * the app below.
 */
export const lunariPointerHeld = ref(false)
