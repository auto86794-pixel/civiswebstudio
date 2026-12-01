document.addEventListener('contextmenu', (event) => {
  if (event.target instanceof Element &&
      event.target.closest('input, textarea, select, [contenteditable="true"]')) {
    return;
  }

  event.preventDefault();
});
