/**
 * Enter sends and Shift+Enter starts a new line, in every text box of the app.
 * Without `send` the box submits the form it sits in. While an input method is
 * still composing a word, Enter belongs to it.
 */
export function enterToSend(send) {
  return (event) => {
    if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent?.isComposing || event.keyCode === 229) return;
    event.preventDefault();
    if (send) send();
    else event.currentTarget.form?.requestSubmit();
  };
}
