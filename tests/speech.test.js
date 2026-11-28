import test from 'node:test'
import assert from 'node:assert/strict'
import { synthesizePrompt } from '../server/speech.js'

const prompt = 'तीन किलो तक पहुँचने के लिए अगला कदम कैसे लोगे?'
const mp3 = Buffer.concat([Buffer.from('ID3'), Buffer.alloc(300)]).toString('base64')
const narration = (text, data = mp3, finish_reason = 'stop') =>
  Response.json({choices: [{finish_reason, message: {audio: {transcript: text, data}}}]})

test('requests verbatim Hindi narration and accepts the matching audio transcript', async () => {
  const base64 = await synthesizePrompt(prompt, {apiKey:'test', fetchImpl:async (url, options) => {
    assert.equal(url, 'https://api.openai.com/v1/chat/completions')
    assert.equal(options.headers.Authorization, 'Bearer test')
    const payload = JSON.parse(options.body)
    assert.ok(payload.messages[1].content.endsWith('<script>' + prompt + '</script>'))
    assert.equal(payload.model, 'gpt-audio-1.5')
    assert.equal(payload.audio.format, 'mp3')
    assert.deepEqual(payload.modalities, ['text','audio'])
    assert.equal(payload.store, false)
    assert.match(payload.messages[0].content, /Hindi/)
    assert.ok(options.signal instanceof AbortSignal)
    return narration(prompt.replace('?', '।'))
  }})
  assert.equal(base64, mp3)
})

test('narration must preserve Hindi number words, digits, fractions, and operators', async () => {
  const text = 'तीन किलो के 96 − 2.5 रुपये कैसे मिले?'
  for (const response of [
    narration(text.replace('तीन', 'चार')), narration(text.replace('तीन', '')),
    narration(text.replace('96', '90')), narration(text.replace('2.5', '2 5')),
    narration(text.replace('−', '+')), narration('इसका जवाब 93.5 है।'),
    narration(text, mp3, 'length'), narration(text, Buffer.from('not MP3').toString('base64')),
  ]) {
    assert.equal(await synthesizePrompt(text,{apiKey:'test',fetchImpl:async()=>response}), null)
  }
  const spelling = 'यह अड़तालीस किन रुपयों को दिखाता है?'
  assert.equal(await synthesizePrompt(spelling, {apiKey:'test',
    fetchImpl:async()=>narration(spelling.replace('ड़','ड़').replace('?', '।'))}),mp3)
})

test('fixed prompts, missing credentials, oversized text and cancelled turns skip synthesis', async () => {
  let calls = 0
  const fetchImpl = async () => { calls++; return new Response(null,{status:503}) }
  for (const [text, apiKey, signal] of [
    ['कैसे किया?', 'test'], [prompt, ''], ['क'.repeat(1201), 'test'], [prompt, 'test', AbortSignal.abort()],
  ]) assert.equal(await synthesizePrompt(text, {apiKey, fetchImpl, signal}), null)
  assert.equal(calls, 0)
})

test('audio failures and oversized streamed responses leave the text available', async () => {
  let cancelled = false
  const huge = new ReadableStream({
    pull(controller) { controller.enqueue(new Uint8Array(64 * 1024)) },
    cancel() { cancelled = true },
  })
  for (const response of [Response.json({error:'unavailable'}, {status:503}), new Response('<html>'), new Response(huge)]) {
    assert.equal(await synthesizePrompt(prompt, {apiKey:'test', fetchImpl:async () => response}), null)
  }
  assert.equal(cancelled, true)
  const abort = new AbortController()
  const pending = synthesizePrompt(prompt, {apiKey:'test', signal:abort.signal, fetchImpl:(_, {signal}) => new Promise((resolve,reject) => {
    signal.addEventListener('abort', () => reject(signal.reason), {once:true})
  })})
  abort.abort()
  assert.equal(await pending, null)
})
