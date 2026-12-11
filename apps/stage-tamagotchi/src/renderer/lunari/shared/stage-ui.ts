import { ref } from 'vue'

/**
 * Whether a lunari module hides the islands of the stage window, such as the controls at its bottom.
 *
 * The stage page adds it to the `v-show` of those islands. The desktop companion hides them, and shows them for a few
 * seconds after a click on the character.
 */
export const lunariStageUiHidden = ref(false)
