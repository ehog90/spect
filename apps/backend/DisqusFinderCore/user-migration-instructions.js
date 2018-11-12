//create temp comments  (copy from all comments - comments-all-temp) collection  with unique comment ID index and date index
//execute copy temp comments.
//execute migrate users.

db.getCollection('users').find({'user.status': null}, {$set: {'users.status': 'ALIVE', lastSeen: new Date()}}, {multi: true});