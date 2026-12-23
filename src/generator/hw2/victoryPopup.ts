/**
 * The victory screen the final arena opens (`OpenPopupWindow`, no `Class`).
 *
 * Our own window rather than the stock `gui/slideshow/popup_end.gui`: that one
 * belongs to a slideshow and sends its buttons to the slideshow window, so
 * opened by a script both of them throw a null pointer access (game log,
 * hw2cg_70). A plain `PopupWindow` without a parent window handles the func
 * `close` itself (PopupWindow.as), so this has the one button that can work.
 */

export interface VictoryPopupText {
  /** `.lang` key references */
  title: string
  lines: readonly string[]
  button: string
}

const WIDTH = 320
const INNER = WIDTH - 16
const LINE_H = 14

export function renderVictoryPopup(t: VictoryPopupText): string {
  const bodyH = t.lines.length * LINE_H + 14
  const line = (key: string, i: number): string =>
    `\t\t\t\t\t<text text="${key}" align="center" font="gui/fonts/arial11.fnt" anchor="0.5 0.5" offset="0 ${(i - (t.lines.length - 1) / 2) * LINE_H}" />`
  return [
    '<gui>',
    '\t<sprites>',
    '\t\t%include "gui/scalablebutton_sprites.inc"',
    '\t</sprites>',
    '',
    '\t<doc>',
    `\t\t<panel width="${WIDTH}" style="clay" padding="8 8" offset="0 0" anchor="0.5 0.5">`,
    '\t\t\t<group flow="vbox" inner="true" spacing="1 0">',
    `\t\t\t\t<group width="${INNER}" height="20" offset="0 0">`,
    `\t\t\t\t\t<text text="${t.title}" align="center" font="gui/fonts/arial11_bold.fnt" anchor="0.5 0.5" offset="0 0" color="#FFC000FF" />`,
    '\t\t\t\t</group>',
    `\t\t\t\t<panel style="dark" width="${INNER}" height="${bodyH}" offset="0 0">`,
    ...t.lines.map(line),
    '\t\t\t\t</panel>',
    `\t\t\t\t<group width="${INNER}" height="24" offset="0 0">`,
    `\t\t\t\t\t<scalebutton text="${t.button}" spriteset="scalebutton-regular" width="100" anchor="0.5 0.0" offset="0 3" textoffset="0 0" font="gui/fonts/arial11.fnt" func="close" action="MenuAccept" />`,
    '\t\t\t\t</group>',
    '\t\t\t</group>',
    '\t\t</panel>',
    '\t</doc>',
    '</gui>',
    ''
  ].join('\n')
}

export interface VictorySlideText {
  /** `.lang` key references */
  title: string
  text: string
  button: string
}

/**
 * One slide of the optional victory slideshow: a popup like the one above, on
 * a black screen (the stock `slideshow.gui`'s rect) with a wrapped text (as in
 * its `intro/slide_*.gui`).
 *
 * Not `OpenSlideShow`: that unlocks the player's Steam victory achievements,
 * and the playtester got stuck in the stock outro (E5). The slides are opened
 * last first on top of the victory window instead (`buildBossArena`), and
 * closing one shows the next. Every one closes with its button or with Escape,
 * and none waits for a timer or another player.
 */
export function renderVictorySlide(t: VictorySlideText): string {
  return [
    '<gui>',
    '\t<sprites>',
    '\t\t%include "gui/scalablebutton_sprites.inc"',
    '\t</sprites>',
    '',
    '\t<doc>',
    '\t\t<group>',
    '\t\t\t<rect width="100%" height="100%" color="#000000"></rect>',
    `\t\t\t<text text="${t.title}" align="center" font="gui/fonts/arial11_bold.fnt" anchor="0.5 0.5" offset="0 -60" color="#FFC000FF" />`,
    `\t\t\t<text text="${t.text}" align="center" width="440" font="gui/fonts/arial11.fnt" anchor="0.5 0.5" offset="0 0" />`,
    `\t\t\t<scalebutton text="${t.button}" spriteset="scalebutton-regular" width="100" anchor="0.5 0.5" offset="0 80" textoffset="0 0" font="gui/fonts/arial11.fnt" func="close" action="MenuAccept" />`,
    '\t\t</group>',
    '\t</doc>',
    '</gui>',
    ''
  ].join('\n')
}
