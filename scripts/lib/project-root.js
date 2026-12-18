// Test-only shim: project-root-owner.test.js requires './project-root.js' (its source repository's file name).
// The copy that runs is project-root.cjs, named so it still loads under a "type": "module" package.json.
'use strict';

module.exports = require('./project-root.cjs');
