// A single bottom-centre toast with an optional action button (e.g. "Undo").
let node = null;
let timer = null;

export function showToast(message, actionLabel, onAction, ms = 6000) {
  hideToast();
  node = document.createElement("div");
  node.className = "toast";
  node.setAttribute("role", "status");
  const text = document.createElement("span");
  text.textContent = message;
  node.append(text);
  if (actionLabel) {
    const b = document.createElement("button");
    b.textContent = actionLabel;
    b.onclick = () => {
      hideToast();
      onAction?.();
    };
    node.append(b);
  }
  document.body.append(node);
  timer = setTimeout(hideToast, ms);
}

export function hideToast() {
  clearTimeout(timer);
  node?.remove();
  node = null;
}
