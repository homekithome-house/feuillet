export const STRINGS = {
  en: {
    contents: 'Contents', pages: 'Pages', search: 'Search', zoom: 'Zoom', zoomIn: 'Zoom in', zoomOut: 'Zoom out',
    fullscreen: 'Full screen', exitFullscreen: 'Exit full screen', download: 'Download the PDF', textVersion: 'The whole book as text',
    madeWith: 'Read with', catchMe: 'Catch me', text: 'Text', readText: 'Read the text of these pages', noText: 'No text on this page.', resume: (n) => `Resume at page ${n}`,
    next: 'Next page', previous: 'Previous page', close: 'Close', toolbar: 'Reader', book: 'Book. Use the arrow keys to turn the pages.',
    page: 'Page', of: 'of', openPages: 'Choose a page', searchLabel: 'Search in the book',
    noResult: 'No page contains these words.', results: (n) => (n === 1 ? '1 page' : `${n} pages`),
    here: 'open', goTo: (n) => `Go to page ${n}`, newWindow: 'opens in a new window', failed: 'This book could not be opened.', mb: 'MB', kb: 'kB',
  },
  fr: {
    contents: 'Sommaire', pages: 'Pages', search: 'Rechercher', zoom: 'Zoom', zoomIn: 'Agrandir', zoomOut: 'Réduire',
    fullscreen: 'Plein écran', exitFullscreen: 'Quitter le plein écran', download: 'Télécharger le PDF', textVersion: 'Tout le livre en texte',
    madeWith: 'Lu avec', catchMe: 'Attrapez-moi', text: 'Texte', readText: 'Lire le texte de ces pages', noText: 'Aucun texte sur cette page.', resume: (n) => `Reprendre à la page ${n}`,
    next: 'Page suivante', previous: 'Page précédente', close: 'Fermer', toolbar: 'Lecture', book: 'Livre. Les flèches du clavier tournent les pages.',
    page: 'Page', of: 'sur', openPages: 'Choisir une page', searchLabel: 'Rechercher dans le livre',
    noResult: 'Aucune page ne contient ces mots.', results: (n) => (n === 1 ? '1 page' : `${n} pages`),
    here: 'ouverte', goTo: (n) => `Aller à la page ${n}`, newWindow: 'nouvelle fenêtre', failed: 'Ce livre n’a pas pu s’ouvrir.', mb: 'Mo', kb: 'Ko',
  },
};
