<?php
// Copy to config.php and adapt. Keep "data" outside the public folder of the site.
return [
    'data'     => '/home/you/feuillet-data',   // folder for the database, must not be reachable from the web
    'book'     => dirname(__DIR__),            // folder of the book (where book.json is)
    'address'  => 'https://example.org/catalogue/', // public address, used to write personal links
    'keep'     => 395,                         // days a visit is kept
    'contacts' => 1095,                        // days a contact is kept
];
