// Bridge to the ESM modules in /shared (Node >= 22.12 supports require() of ES modules).
const resumeModel = require('../../shared/resumeModel.js');
const resumeScore = require('../../shared/resumeScore.js');
const matching = require('../../shared/matching.js');
const skills = require('../../shared/skills.js');
const writing = require('../../shared/writing.js');
const resumeDiff = require('../../shared/resumeDiff.js');

module.exports = { ...resumeModel, ...resumeScore, ...matching, ...skills, ...writing, ...resumeDiff };
