//create temp comments  (copy from all comments - comments-all-temp) collection  with unique comment ID index and date index
//execute copy temp comments.
//execute migrate users.

db.getCollection('users').find({'user.status': null}, {$set: {'users.status': 'ALIVE', lastSeen: new Date()}}, {multi: true});
db.getCollection('users').update({label: {$exists: false}}, {$set: {label: null}}, {multi: true});
db.getCollection('users').update({blocked: {$exists: false}}, {$set: {blocked: false}}, {multi: true});
db.getCollection('users').update({watched: {$exists: false}}, {$set: {watched: false}}, {multi: true});

db.createView('watched-users','users', [{$match: {status: 'ALIVE', watched: true}}]);