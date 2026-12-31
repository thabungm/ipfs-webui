/* global it, expect */
import { jest } from '@jest/globals'
import { composeBundlesRaw } from 'redux-bundler'
import createFilesBundle from './files/index.js'
import { ACTIONS } from './files/consts.js'
import { CID } from 'multiformats/cid'

const iterate = async function * (items) {
  yield * items
}

function createMockIpfsBundle (ipfs) {
  return {
    name: 'ipfs',
    getExtraArgs: () => ({ getIpfs: () => ipfs }),
    selectIpfsConnected: () => true,
    selectIpfsReady: () => true
  }
}
const createMockIpfs = () => {
  return {
    addAll: jest.fn((files) => iterate(files.map((file) => ({
      path: file.path,
      cid: CID.parse('QmdfTbBqBPQ7VNxZEYEj14VmRuZBkqFbiwReogJgS1zR1n'),
      size: file.size
    })))),
    files: {
      cp: jest.fn()
    },
    refs: jest.fn(() => iterate([]))
  }
}

function createStore (ipfs, url = '') {
  return composeBundlesRaw(
    createMockIpfsBundle(ipfs),
    {
      name: 'mockRoutesBundle',
      selectRouteInfo: () => ({
        url
      })
    },
    createFilesBundle()
  )()
}

it('write single file to root', async () => {
  const ipfs = createMockIpfs()
  const store = createStore(ipfs)

  const input = [{
    path: 'test.txt',
    size: 400
  }]

  await store.doFilesWrite(input, '/')

  expect(ipfs.addAll.mock.calls.length).toBe(1)
  expect(ipfs.addAll.mock.calls[0][0][0]).toBe(input[0])
  expect(ipfs.files.cp.mock.calls.length).toBe(1)
  expect(ipfs.files.cp.mock.calls[0][0]).toBe('/ipfs/QmdfTbBqBPQ7VNxZEYEj14VmRuZBkqFbiwReogJgS1zR1n')
  expect(ipfs.files.cp.mock.calls[0][1]).toBe('/test.txt')
})

it('write single file to directory', async () => {
  const ipfs = createMockIpfs()
  const store = createStore(ipfs)

  const input = [{
    path: 'test.txt',
    size: 400
  }]

  await store.doFilesWrite(input, '/dir')

  expect(ipfs.addAll.mock.calls.length).toBe(1)
  expect(ipfs.addAll.mock.calls[0][0][0]).toBe(input[0])
  expect(ipfs.files.cp.mock.calls.length).toBe(1)
  expect(ipfs.files.cp.mock.calls[0][0]).toBe('/ipfs/QmdfTbBqBPQ7VNxZEYEj14VmRuZBkqFbiwReogJgS1zR1n')
  expect(ipfs.files.cp.mock.calls[0][1]).toBe('/dir/test.txt')
})

it('write multiple file', async () => {
  const ipfs = createMockIpfs()
  const store = createStore(ipfs)

  const input = [{
    path: 'wow.txt',
    size: 566
  },
  {
    path: 'test.txt',
    size: 400
  }]

  await store.doFilesWrite(input, '/')

  expect(ipfs.addAll.mock.calls.length).toBe(1)
  expect(ipfs.addAll.mock.calls[0][0][0]).toBe(input[0])
  expect(ipfs.addAll.mock.calls[0][0][1]).toBe(input[1])
  expect(ipfs.files.cp.mock.calls.length).toBe(2)
  expect(ipfs.files.cp.mock.calls[0][0]).toBe('/ipfs/QmdfTbBqBPQ7VNxZEYEj14VmRuZBkqFbiwReogJgS1zR1n')
  expect(ipfs.files.cp.mock.calls[0][1]).toBe('/wow.txt')
  expect(ipfs.files.cp.mock.calls[1][0]).toBe('/ipfs/QmdfTbBqBPQ7VNxZEYEj14VmRuZBkqFbiwReogJgS1zR1n')
  expect(ipfs.files.cp.mock.calls[1][1]).toBe('/test.txt')
})

it('write multiple file with ignored file', async () => {
  const ipfs = createMockIpfs()
  const store = createStore(ipfs)

  const input = [{
    path: 'wow.txt',
    size: 566
  },
  {
    path: '.DS_Store',
    size: 566
  },
  {
    path: 'test.txt',
    size: 400
  }]

  await store.doFilesWrite(input, '/')

  expect(ipfs.addAll.mock.calls.length).toBe(1)
  expect(ipfs.addAll.mock.calls[0][0][0]).toBe(input[0])
  expect(ipfs.addAll.mock.calls[0][0][1]).toBe(input[2])
  expect(ipfs.files.cp.mock.calls.length).toBe(2)
  expect(ipfs.files.cp.mock.calls[0][0]).toBe('/ipfs/QmdfTbBqBPQ7VNxZEYEj14VmRuZBkqFbiwReogJgS1zR1n')
  expect(ipfs.files.cp.mock.calls[0][1]).toBe('/wow.txt')
  expect(ipfs.files.cp.mock.calls[1][0]).toBe('/ipfs/QmdfTbBqBPQ7VNxZEYEj14VmRuZBkqFbiwReogJgS1zR1n')
  expect(ipfs.files.cp.mock.calls[1][1]).toBe('/test.txt')
})

const helloCid = 'bafkqac3imvwgy3zao5xxe3de'

it('doFilesAddPath copies into MFS, then fetches the whole tree when downloadAll is set (import-full-tree AC5)', async () => {
  const ipfs = createMockIpfs()
  const calls = []
  ipfs.files.cp = jest.fn(async () => { calls.push('cp') })
  ipfs.refs = jest.fn(() => {
    calls.push('refs')
    return iterate([{ ref: 'bafy-child', err: '' }])
  })
  const store = createStore(ipfs, '/files')
  // the real list refresh needs `files.stat`, which the mock doesn't provide
  store.doFilesFetch = jest.fn(() => Promise.resolve())

  await store.doFilesAddPath('/files', helloCid, 'hello.txt', { downloadAll: true })

  expect(calls).toEqual(['cp', 'refs'])
  expect(ipfs.files.cp).toHaveBeenCalledWith('/ipfs/' + helloCid, '/hello.txt')
  expect(ipfs.refs).toHaveBeenCalledWith('/ipfs/' + helloCid, expect.objectContaining({ recursive: true }))

  const state = store.getState()
  expect(state.files.pending).toEqual([])
  expect(state.files.finished.length).toBe(1)
  expect(state.files.finished[0].type).toBe(ACTIONS.ADD_BY_PATH)
})

it('doFilesAddPath stays lazy without downloadAll (import-full-tree AC5)', async () => {
  const ipfs = createMockIpfs()
  const store = createStore(ipfs, '/files')
  store.doFilesFetch = jest.fn(() => Promise.resolve())

  await store.doFilesAddPath('/files', helloCid, 'hello.txt')
  await store.doFilesAddPath('/files', helloCid, 'hello-2.txt', { downloadAll: false })

  expect(ipfs.refs).not.toHaveBeenCalled()
  expect(ipfs.files.cp.mock.calls.length).toBe(2)
})

it('doFilesAddPath fails the job when the node reports an error during the full download (import-full-tree AC6)', async () => {
  const ipfs = createMockIpfs()
  ipfs.refs = jest.fn(() => iterate([{ ref: '', err: 'block was not found' }]))
  const store = createStore(ipfs, '/files')
  store.doFilesFetch = jest.fn(() => Promise.resolve())

  await expect(store.doFilesAddPath('/files', helloCid, 'hello.txt', { downloadAll: true })).rejects.toThrow('block was not found')

  const state = store.getState()
  expect(state.files.pending).toEqual([])
  expect(state.files.finished).toEqual([])
  expect(state.files.failed.length).toBe(1)
  expect(state.files.failed[0].type).toBe(ACTIONS.ADD_BY_PATH)
  expect(state.files.failed[0].init).toBe(helloCid)
  expect(state.files.failed[0].error.message).toBe('block was not found')
  expect(store.doFilesFetch).toHaveBeenCalled()
})

it('closing the import panel while a full download runs dismisses the job cleanly (import-full-tree AC7)', async () => {
  const ipfs = createMockIpfs()
  let refsStarted
  const started = new Promise((resolve) => { refsStarted = resolve })
  let release
  const gate = new Promise((resolve) => { release = resolve })
  ipfs.refs = jest.fn(async function * () {
    refsStarted()
    await gate
    yield { ref: 'bafy-child', err: '' }
  })
  const store = createStore(ipfs, '/files')
  store.doFilesFetch = jest.fn(() => Promise.resolve())

  const job = store.doFilesAddPath('/files', helloCid, 'hello.txt', { downloadAll: true })
  await started

  expect(store.selectFilesPending().length).toBe(1)
  store.doFilesClear()
  expect(store.selectFilesPending().length).toBe(0)

  release()
  await expect(job).resolves.toEqual([{ path: 'hello.txt', size: 0 }])

  const state = store.getState()
  expect(state.files.pending).toEqual([])
  expect(state.files.finished).toEqual([])
  expect(state.files.failed).toEqual([])
  // once right after the copy, once in the job's `finally`
  expect(store.doFilesFetch.mock.calls.length).toBe(2)
})
