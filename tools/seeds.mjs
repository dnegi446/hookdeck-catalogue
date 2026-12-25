// Search seeds for the catalogue. ARTISTS comes straight from the app (js/artists.js) so the two never drift apart.
import fs from 'node:fs';
const src = fs.readFileSync(new URL('../js/artists.js', import.meta.url), 'utf8');
export const APP_ARTISTS = new Function(src + '; return ARTISTS;')();

// Extra well-known names used only as SEARCH seeds (songs found are still checked by YouTube data, not by this list).
export const EXTRA = {
  hindi: ['Pritam','Vishal Mishra','Mika Singh','Yo Yo Honey Singh','Honey Singh','Tony Kakkar','Sachet Tandon','Palak Muchhal','Asees Kaur','Dhvani Bhanushali','Vishal Dadlani','Mohit Chauhan','KK','Kumar Sanu','Alka Yagnik','Asha Bhosle','Mukesh','Kailash Kher','Divine','Raftaar','Emiway Bantai','King','Tulsi Kumar','Stebin Ben','Jonita Gandhi','Sunidhi Chauhan','Benny Dayal','Papon','Mohammed Irfan','Ankit Tiwari'],
  punjabi: ['Sidhu Moose Wala','Gippy Grewal','Mankirt Aulakh','Kaka','Jass Manak','Parmish Verma','Sunanda Sharma','Gur Sidhu','Shubh','Harrdy Sandhu','Jordan Sandhu','Nimrat Khaira','Bohemia','Honey Singh','Surjit Bindrakhia','Kulwinder Billa','R Nait','Gulab Sidhu','Ranjit Bawa','Navaan Sandhu','Sartaj Virk','Dilpreet Dhillon','Himmat Sandhu','Maninder Buttar'],
  haryanvi: ['Ajay Hooda','Sapna Choudhary','Renuka Panwar','Masoom Sharma','KD','Raju Punjabi','Diler Kharkiya','Ruchika Jangid','Amit Saini Rohtakiya','Sumit Goswami','Vishvajeet Choudhary','Gulzaar Chhaniwala'],
  bhojpuri: ['Pawan Singh','Khesari Lal Yadav','Neelkamal Singh','Arvind Akela Kallu','Shilpi Raj','Ritesh Pandey','Dinesh Lal Yadav Nirahua','Samar Singh','Pramod Premi Yadav','Priyanka Singh','Antra Singh Priyanka'],
  marathi: ['Ajay Atul','Adarsh Shinde','Anand Shinde','Vaishali Made','Shankar Mahadevan','Avadhoot Gupte','Jasraj Joshi','Rohit Raut','Sonu Nigam Marathi'],
  gujarati: ['Kinjal Dave','Geeta Rabari','Jignesh Kaviraj','Falguni Pathak','Rakesh Barot','Vijay Suvada','Kirtidan Gadhvi','Arvind Barot','Hemant Chauhan'],
  tamil: ['Anirudh Ravichander','A. R. Rahman','Yuvan Shankar Raja','Harris Jayaraj','D Imman','Sid Sriram','Dhanush','Ilaiyaraaja','Santhosh Narayanan','G V Prakash Kumar'],
  telugu: ['Devi Sri Prasad','Thaman S','Sid Sriram','Anurag Kulkarni','M M Keeravani','Mangli','Ram Miriyala','Armaan Malik','Anirudh Ravichander'],
  bengali: ['Arijit Singh','Anupam Roy','Shreya Ghoshal','Hemanta Mukherjee','Kishore Kumar','Nachiketa','Rupam Islam','Lopamudra Mitra'],
  english: ['The Weeknd','Dua Lipa','Ed Sheeran','Justin Bieber','Bruno Mars','Rihanna','Coldplay','Imagine Dragons','Alan Walker','Martin Garrix','Calvin Harris','David Guetta','Eminem','Taylor Swift','Post Malone','Billie Eilish','Ariana Grande','Maroon 5','Charlie Puth','Shawn Mendes','Sia','Adele','Pitbull','Linkin Park','Queen','Michael Jackson','Kygo','Marshmello','Zayn','Selena Gomez'],
  himachali: ['Kuldeep Sharma','Surender Negi','Karnail Rana','Pammi Thakur','Gaurav Rana'],
  uk07: ['Pandavaas','Gajendra Rana','Meena Rana','Pritam Bhartwan','Narendra Singh Negi','Kishan Mahipal']
};

// What to search per language (language word added to the query where the plain name would be ambiguous).
export const LANGS = {
  hindi:    { word: 'hindi bollywood',   gen: true },
  punjabi:  { word: 'punjabi',           gen: true },
  haryanvi: { word: 'haryanvi',          gen: true },
  bhojpuri: { word: 'bhojpuri',          gen: true },
  marathi:  { word: 'marathi',           gen: true },
  gujarati: { word: 'gujarati',          gen: true },
  tamil:    { word: 'tamil',             gen: true },
  telugu:   { word: 'telugu',            gen: true },
  bengali:  { word: 'bengali',           gen: true },
  english:  { word: 'english',           gen: true },
  himachali:{ word: 'himachali pahari',  gen: true },
  uk07:     { word: 'garhwali kumaoni uttarakhand', gen: true },
};

// kind -> query phrases (all run per language) + title words that also tag a song with that kind.
export const KINDS = {
  party:     { q: ['party songs','dj remix party','club songs','dance floor hits'],         words: /\b(party|club|dj|remix|bass|dance floor|nonstop)\b/i },
  dance:     { q: ['dance songs','nachne wale gaane','item song','wedding dance songs'],    words: /\b(dance|nach|nachde|item|thumka|dhol)\b/i },
  romantic:  { q: ['romantic songs','love songs','pyar ke gaane'],                          words: /\b(romantic|love|pyar|ishq|ishaq|mohabbat|prem|pyaar)\b/i },
  sad:       { q: ['sad songs','dard bhare gaane','breakup songs','heartbreak songs'],      words: /\b(sad|dard|bewafa|judai|alvida|broken|breakup|tanha|rula)\b/i },
  chill:     { q: ['chill songs','lofi songs','slow songs','acoustic unplugged'],           words: /\b(lofi|lo-fi|chill|unplugged|acoustic|slowed|reverb|mashup)\b/i },
  workout:   { q: ['gym workout songs','motivational songs','high energy songs'],           words: /\b(gym|workout|motivation|motivational|rap|attitude|swag)\b/i },
  wedding:   { q: ['wedding songs','shaadi songs','sangeet songs','mehndi songs','bidaai songs'], words: /\b(wedding|shaadi|sangeet|mehndi|haldi|bidaai|dulha|dulhan|baraat|vivah)\b/i },
  retro:     { q: ['old songs','purane gaane','90s hits','evergreen classics','80s songs'], words: /\b(old|retro|purane|evergreen|classic|90s|80s|70s|golden)\b/i },
  newhits:   { q: ['new songs','latest hits','trending songs','top songs'],                 words: /\b(new|latest|trending)\b/i },
  devotional:{ q: ['bhajan','devotional songs','aarti','bhakti songs'],                     words: /\b(bhajan|aarti|bhakti|devotional|jagran|bholenath|hanuman chalisa|shiv|mata rani|krishna bhajan)\b/i },
  patriotic: { q: ['desh bhakti songs','patriotic songs'],                                   words: /\b(desh|patriot|vande mataram|tiranga|bharat)\b/i },
  rap:       { q: ['rap songs','hip hop songs'],                                             words: /\b(rap|hip hop|hiphop|rapper|cypher)\b/i },
};
