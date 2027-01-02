import { Color, Vector3 } from 'three';

export const SUN = new Vector3(-0.52, 0.72, 0.46).normalize();
export const PAL = {
  fog: '#9fd0ee',
  sunLight: '#fff3da',
  skyLight: '#bcd8ff',
  groundLight: '#5f8f63',
  jacket: '#ff5a36', jacketBand: '#fff1dc', pants: '#27305c', skin: '#e9a878', shoe: '#fbfbf6', hair: '#3a2430',
  helmet: '#ffd23e', scarf: '#19c2b5', deck: '#ffb02e', deckArt: '#1b2a6b', wheel: '#f2385a', metal: '#c9d2e6', ink: '#1a1f3d',
};
export const col = (c: string) => new Color(c);
