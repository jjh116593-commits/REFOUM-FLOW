using System;
namespace RefoumReceiver {
 static class WindowHostScript {
  public const string Source=@";
// The dedicated quick/chat header is a native move region; controls remain interactive.
(() => {
  document.addEventListener('pointerdown', event => {
    if (event.button !== 0 || event.isPrimary === false) return;
    const target = event.target;
    if (!target || !target.closest || !target.closest('.titlebar')) return;
    if (target.closest('button,input,select,textarea,a,summary,[role=button],[contenteditable=true]')) return;
    if (!window.chrome || !window.chrome.webview) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    window.chrome.webview.postMessage('chat-drag');
  }, true);
})();
";
 }
}
