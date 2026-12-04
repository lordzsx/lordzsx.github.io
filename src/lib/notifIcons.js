// Central notification icons for My Zord.
//
// Embedded as data URIs so they NEVER 404 and always render the ZORD brand
// (the app has no local icon assets / favicon resolves to an external URL).
//
// NOTIF_BADGE — 24x24 white-on-transparent "Z" mark.
//   This is the Web Push equivalent of Android's Notification smallIcon:
//   Android only displays status-bar icons in white, so the badge must be a
//   white glyph on a transparent background — a coloured icon here would fall
//   back to the default white bell in the status bar.
//
// NOTIF_ICON — 192x192 crimson rounded-square brand mark (the large icon shown
//   in the notification body).

export const NOTIF_BADGE =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABgAAAAYCAYAAADgdz34AAAALklEQVR42mNgGAXEgv9UBqMWkG4BteNwhBpMs7AeNXgIG0zTdDxa2A2/0nT4AgBdcDT21qSv7wAAAABJRU5ErkJggg==';

export const NOTIF_ICON =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAMAAAADACAYAAABS3GwHAAADG0lEQVR42u3du01EQRBE0Qliw9n8oyCXResgJH7GGxA995RU7jN66liAWOuf5+V2f+jsLjFwBcTgtQnCo2oSgwfUJAQPpkkIHkizEDyKJhF4CM1CcHzNInB0zSJwbM0icGTNInBczSJwVM0icEzNInBETSNwQM0CcDzNInA0TSNwMM0CcCxNI3AozQK48nGRv8ivIgBAsgCuflhkAoAvEQAgAAAgRQA7PioyBcAHBAAIAAAIAABIDMCuD4pMAvCGAAABAAABAAABAAABAAABAAABAAA5GMDOj4kAIAKACAAiAIgAIAKACAAiAIgAIAKACAAiAIgAIAKACAAiAIgAIDIFgPY6HQkAmhw+AJoePgCaHj4Amh4+AJoePgCaHj4Amh4+AJoePgCGnx4+AIafHj4Ahp8ePgBGnx4+AIafHj4Ahp8ePgCGnx4+AIafHj4Ahp8ePgCGnx4+AIafHj4Ahp8dPQCGnx8+AIafHj4Ahp8ePgCGnx4+AIafHj4Ahp8ePgCG720AMHwAHMHwAVDDB0ANHwD1C2oAqOEDoIYPgOEbPgCGb/gAGL7hA2D4hg+A4Rs+AIZv9AAYvuEDYPiGD4DhGz4Ahm/4ABi+4QNg+IYPgOErAIavABi+AmD4CoDhKwB+QU0BMHwFwPA1DMDwNQnA8DUJwPA1CcDwNQnA8DUJwOg1CcDwNQnA8DUJwPA1CcDwNQnA8DUJwPA1CcDwNQnA8DUJwPA1CcDwNQvA8BUAw1cADF8BMHwFwPDVD8IO+wMYOScACAAACAAACAAACAAACAAACAAACAAACAAACAAACAAACAAACAAACAAACAAACAAACAAASBLAMwAIAAAIAAAIAAAIAAAIAAAIAAAIAADIuQB2IRCZBGC9DwACAAACAAASBLADgcgUAOuzACAAACBVAFcRiEwAsL6L/xulx/9fsJ/iSJodPwCaBwCBpscPgOYBQKDp8UOg+fEDoHkAEGh6/BBofvwQaH78EGh+/BBofvwQaH78EGh+/BBofvwgaH74EKjxg6CGD4IaPghq+DCo0QOhAwb/CkmXlszYGNX5AAAAAElFTkSuQmCC';