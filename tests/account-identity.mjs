import assert from 'node:assert/strict'
import {usernameEmail,loginEmail} from '../src/accountIdentity.ts'
assert.equal(usernameEmail(' Teacher_01 '),'teacher_01@users.edumentor.invalid')
assert.equal(loginEmail('Teacher_01'),'teacher_01@users.edumentor.invalid')
assert.equal(loginEmail('owner@example.test'),'owner@example.test')
assert.equal(usernameEmail('owner@example.test'),null)
for(const bad of ['ab','-abc','a b','a.b','ชื่อผู้ใช้','a'.repeat(33),'abc@example.test'])assert.equal(usernameEmail(bad),null)
assert.equal(loginEmail('a b'),null)
console.log('PASS deterministic username alias and existing email compatibility')
