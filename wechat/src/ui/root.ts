import { Container, containerData } from './nodes';
import { onSnapshot } from './sink';

/** The page's UI tree: data path "ui" (children in ui.k). Popovers rendered through a portal go here too. */
export const uiContainer = new Container(() => 'ui');

onSnapshot(() => ({ 'ui.k': containerData(uiContainer) }));
