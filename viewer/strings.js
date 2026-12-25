export const STRINGS = {
  en: {
    contents: 'Contents', pages: 'Pages', search: 'Search', zoom: 'Zoom', zoomIn: 'Zoom in', zoomOut: 'Zoom out',
    fullscreen: 'Full screen', exitFullscreen: 'Exit full screen', download: 'Download the PDF', textVersion: 'The whole book as text',
    madeWith: 'Read with', catchMe: 'Catch me', tilt: 'Turn your phone to see two pages', dismiss: 'No, thank you', yourName: 'Your name', yourReach: 'Your phone number or e-mail', send: 'Send', thanks: 'Thank you. We will get back to you.', checkReach: 'This phone number or e-mail does not look right.', notSent: 'This could not be sent. Please try again.', text: 'Text', readText: 'Read the text of these pages', noText: 'No text on this page.', resume: (n) => `Resume at page ${n}`,
    next: 'Next page', previous: 'Previous page', close: 'Close', toolbar: 'Reader', book: 'Book. Use the arrow keys to turn the pages.',
    page: 'Page', of: 'of', openPages: 'Choose a page', searchLabel: 'Search in the book',
    noResult: 'No page contains these words.', results: (n) => (n === 1 ? '1 page' : `${n} pages`),
    here: 'open', goTo: (n) => `Go to page ${n}`, newWindow: 'opens in a new window', share: 'Share', copied: 'Link copied', notCopied: 'Not copied', shareTag: 'share',
    ask: 'This link was sent to you personally. May its sender see which pages you look at? If you say no, the book opens all the same and nothing is measured.', agree: 'I agree', refuse: 'No, thank you', failed: 'This book could not be opened.', mb: 'MB', kb: 'kB',
  },
  fr: {
    contents: 'Sommaire', pages: 'Pages', search: 'Rechercher', zoom: 'Zoom', zoomIn: 'Agrandir', zoomOut: 'Réduire',
    fullscreen: 'Plein écran', exitFullscreen: 'Quitter le plein écran', download: 'Télécharger le PDF', textVersion: 'Tout le livre en texte',
    madeWith: 'Lu avec', catchMe: 'Attrapez-moi', tilt: 'Tournez le téléphone pour voir deux pages', dismiss: 'Non merci', yourName: 'Votre nom', yourReach: 'Votre téléphone ou votre mail', send: 'Envoyer', thanks: 'Merci. Nous revenons vers vous.', checkReach: 'Ce téléphone ou ce mail ne semble pas complet.', notSent: 'L’envoi n’a pas abouti. Réessayez dans un instant.', text: 'Texte', readText: 'Lire le texte de ces pages', noText: 'Aucun texte sur cette page.', resume: (n) => `Reprendre à la page ${n}`,
    next: 'Page suivante', previous: 'Page précédente', close: 'Fermer', toolbar: 'Lecture', book: 'Livre. Les flèches du clavier tournent les pages.',
    page: 'Page', of: 'sur', openPages: 'Choisir une page', searchLabel: 'Rechercher dans le livre',
    noResult: 'Aucune page ne contient ces mots.', results: (n) => (n === 1 ? '1 page' : `${n} pages`),
    here: 'ouverte', goTo: (n) => `Aller à la page ${n}`, newWindow: 'nouvelle fenêtre', share: 'Partager', copied: 'Lien copié', notCopied: 'Copie refusée', shareTag: 'partage',
    ask: 'Ce lien vous a été envoyé personnellement. Acceptez-vous que son expéditeur voie les pages que vous regardez ? Si vous refusez, le livre s’ouvre de la même façon et rien n’est mesuré.', agree: 'J’accepte', refuse: 'Non merci', failed: 'Ce livre n’a pas pu s’ouvrir.', mb: 'Mo', kb: 'Ko',
  },
};
