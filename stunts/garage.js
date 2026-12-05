'use strict';

(() => {
  const form = document.querySelector('.setup');
  const { car, gear, track } = form.elements;
  const editor = document.getElementById('editor');
  const storageKey = 'stuntex:garage:v1';
  const customName = window.StuntExCustomTrack?.selectedName();
  if (customName) track.add(new Option(customName, 'custom'));
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey)) || {};
    for (const select of [car, gear, track]) {
      if (Array.from(select.options).some(option => option.value === saved[select.name])) select.value = saved[select.name];
    }
  } catch { /* Driving works with browser storage disabled. */ }
  function remember() {
    editor.href = 'editor?' + new URLSearchParams({ car: car.value, gear: gear.value });
    try { localStorage.setItem(storageKey, JSON.stringify(Object.fromEntries(new FormData(form)))); }
    catch { /* This session keeps its current selection. */ }
  }
  form.addEventListener('change', remember);
  remember();
})();
