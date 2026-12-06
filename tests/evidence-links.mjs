import assert from 'node:assert/strict'
import {normalizeEvidenceUrl as n,youtubeAt,drivePdfPreview} from '../src/evidenceLinks.ts'
const y='https://www.youtube.com/watch?v=AbcDef123_4',g='https://drive.google.com/file/d/ExampleFileId123/view'
for(const u of [y,'https://youtu.be/AbcDef123_4?si=ignored','https://m.youtube.com/watch?v=AbcDef123_4&t=1','https://www.youtube.com/shorts/AbcDef123_4'])assert.equal(n(u,'video'),y)
for(const u of ['https://youtube.com.evil.example/watch?v=AbcDef123_4','javascript:alert(1)','http://youtu.be/AbcDef123_4','https://www.youtube.com@evil.example/watch?v=AbcDef123_4','https://user@www.youtube.com/watch?v=AbcDef123_4','https://www.youtube.com/watch?v=bad','https://www.youtube.com:444/watch?v=AbcDef123_4'])assert.equal(n(u,'video'),null)
assert.equal(n(g+'?usp=sharing','plan'),g);assert.equal(n('https://drive.google.com/open?id=ExampleFileId123','plan'),g)
assert.equal(n('https://docs.google.com/document/d/ExampleFileId123/edit?usp=sharing','plan'),null)
assert.equal(drivePdfPreview(g),'https://drive.google.com/file/d/ExampleFileId123/preview');assert.equal(drivePdfPreview('https://evil.example/file/d/ExampleFileId123/view'),null);assert.equal(drivePdfPreview(y),null)
for(const u of ['https://drive.google.com.evil.example/file/d/ExampleFileId123/view','https://drive.google.com/drive/folders/ExampleFileId123','data:text/html,bad',y])assert.equal(n(u,'plan'),null)
assert.equal(youtubeAt(y,25),y+'&t=25s');assert.equal(youtubeAt(y,-1),null)
console.log('External URL normalization tests passed')
