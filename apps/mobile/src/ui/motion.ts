import { Easing } from 'react-native-reanimated';

/** A strong ease-out for anything that enters or settles without a finger on it. */
export const EASE_OUT = Easing.bezier(0.23, 1, 0.32, 1);

/** How long press feedback takes. Short enough to read as the control itself moving. */
export const PRESS_MS = 120;
