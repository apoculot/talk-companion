// Address of the private Apps Script side. It answers only when the app code is right.
window.TC_API = 'https://script.google.com/macros/s/AKfycbwMPzcIfE5w6CBvjMKXokPs62nI6PO_94KDomIz1cnaxPChwbNQqEcbThF9wk9A8irZqQ/exec';
window.TC_VERSION = '1.4';
// Opened from the home screen icon (see the iOS note in styles.css). Set early, before the first drawing.
if (navigator.standalone === true) document.documentElement.classList.add('inst');
