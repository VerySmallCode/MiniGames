// A captured pointer can still target an old button after a long press.
// Check the actual hit at both ends of a press and allow just its own click.
(() => {
  let press, released;
  const buttonAt = e => document.elementFromPoint(e.clientX,e.clientY)?.closest('button:enabled');
  const listen = (type,fn) => document.addEventListener(type,fn,true);

  function cancel() {
    const old = press;
    press = released = null;
    if (!old) return;
    old.button.classList.remove('pressing');
    if (old.target?.hasPointerCapture(old.id)) old.target.releasePointerCapture(old.id);
    if (old.target && document.activeElement === old.button) old.button.blur();
  }

  function block(e) {
    e.preventDefault();
    e.stopImmediatePropagation();
  }

  listen('pointerdown', e => {
    if (!e.isPrimary) return;
    cancel();
    const button = e.target.closest('button:enabled');
    if (!button || e.button !== 0) return;
    if (buttonAt(e) !== button) return block(e);
    press = {button,target:e.target,id:e.pointerId};
    button.classList.add('pressing');
  });
  listen('pointerup', e => {
    if (!press || press.id !== e.pointerId) return;
    const {button} = press;
    button.classList.remove('pressing');
    if (e.button !== 0 || buttonAt(e) !== button) return cancel();
    press = null;
    released = button;
  });
  listen('click', e => {
    // Keyboard, form and assistive activation have no pointer sequence.
    if (!e.detail && !e.pointerType && !e.clientX && !e.clientY) return;
    const button = e.target.closest('button');
    const expected = released;
    released = null;
    if (button && (button !== expected || buttonAt(e) !== button)) block(e);
  });
  listen('contextmenu', e => {
    const button = e.target.closest('button');
    cancel();
    if (!button) return;
    e.preventDefault();
    button.blur();
  });
  for (const type of ['pointercancel','lostpointercapture']) {
    listen(type, e => {
      // Touch releases implicit capture between a normal pointerup and click.
      if (press && press.id === e.pointerId) cancel();
    });
  }
  listen('pointerleave', e => {
    if (press && press.id === e.pointerId && press.button === e.target) cancel();
  });
  listen('keydown', e => {
    if (e.repeat || (e.key !== ' ' && e.key !== 'Enter')) return;
    const button = e.target.closest('button:enabled');
    if (!button) return;
    cancel();
    press = {button,key:e.key};
    button.classList.add('pressing');
  });
  listen('keyup', e => { if (press?.key === e.key) cancel(); });
  listen('focusout', e => { if (press?.button === e.target) cancel(); });
  listen('dragstart',cancel);
  listen('visibilitychange',cancel);
  addEventListener('blur',cancel);
})();
