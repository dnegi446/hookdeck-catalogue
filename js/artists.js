// HookDeck · Artists shown for each language. Each name is also matched against song titles, so it uses the form titles usually carry.
// Plain script: all files share globals and load in the order listed in index.html.

const ARTISTS = {
  hindi:    ['A. R. Rahman','Arijit Singh','Armaan Malik','Atif Aslam','Badshah','Darshan Raval','Jubin Nautiyal','Kishore Kumar','Lata Mangeshkar','Mohammed Rafi','Neha Kakkar','Shreya Ghoshal','Sonu Nigam','Udit Narayan'],
  punjabi:  ['AP Dhillon','Ammy Virk','Amrinder Gill','B Praak','Babbu Maan','Diljit Dosanjh','Gurdas Maan','Guru Randhawa','Hardy Sandhu','Jasmine Sandlas','Jazzy B','Karan Aujla','Satinder Sartaaj','Sharry Mann','Sidhu Moose Wala'],
  haryanvi: ['Ajay Hooda','Diler Kharkiya','Masoom Sharma','Pranjal Dahiya','Raju Punjabi','Renuka Panwar','Sapna Choudhary','Sumit Goswami','Vijay Varma'],
  bhojpuri: ['Arvind Akela Kallu','Khesari Lal','Neelkamal Singh','Nirahua','Pawan Singh','Pramod Premi','Ritesh Pandey','Samar Singh','Shilpi Raj'],
  marathi:  ['Adarsh Shinde','Ajay Gogavale','Ajay-Atul','Anand Shinde','Avdhoot Gupte','Jasraj Joshi','Shankar Mahadevan','Swapnil Bandodkar','Vaishali Samant'],
  gujarati: ['Aishwarya Majmudar','Atul Purohit','Falguni Pathak','Geeta Rabari','Hemant Chauhan','Jignesh Kaviraj','Kinjal Dave','Kirtidan Gadhvi','Rakesh Barot','Vijay Suvada'],
  tamil:    ['A. R. Rahman','Anirudh','Dhanush','Hariharan','Harris Jayaraj','Ilaiyaraaja','Sid Sriram','Yuvan Shankar Raja'],
  telugu:   ['Anurag Kulkarni','Armaan Malik','Devi Sri Prasad','Geetha Madhuri','Keeravani','Mangli','Ram Miriyala','Sid Sriram','SP Balasubrahmanyam','Thaman'],
  bengali:  ['Anupam Roy','Arijit Singh','Hemanta Mukherjee','Kishore Kumar','Lopamudra Mitra','Nachiketa','Rupankar','Shreya Ghoshal'],
  english:  ['Adele','Alan Walker','Ariana Grande','Avicii','Billie Eilish','Bruno Mars','Calvin Harris','Camila Cabello','Charlie Puth','Coldplay','David Guetta','Drake','Dua Lipa','Ed Sheeran','Eminem','Imagine Dragons','Justin Bieber','Katy Perry','Lady Gaga','Linkin Park','Maroon 5','Martin Garrix','Pitbull','Post Malone','Rihanna','Selena Gomez','Shakira','Shawn Mendes','Sia','Taylor Swift','The Chainsmokers','The Weeknd'],
  himachali:['Kuldeep Sharma','Narender Thakur','Sunil Rana','Mohan Singh Chauhan','Kuldev Kaushal','Karnail Rana','Kamal Nehria','Jerry Bharmouri','Kaku Ram Thakur','Hansraj Raghuwanshi','Piyush Raj','Mamta Bhardwaj','Vandna Dhiman','Poonam Bhardwaj','Suresh Verma','Inder Jeet','Ishant Bhardwaj','Amit Meetu','Pammi Thakur','Abhishek Soni','Raaz Jary','Arun Justa','Sujata Bhardwaj'],
  uk07:     ['Balveer Rana','Gopal Babu Goswami','Inder Arya','Kishan Mahipal','Lalit Mohan Joshi','Meena Rana','Narendra Singh Negi','Pandavaas','Pawandeep Rajan','Pritam Bhartwan'],
};
