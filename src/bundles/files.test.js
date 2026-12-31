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

/**
 * A node that serves a small tree (a root with two child blocks) from a
 * remote peer, and tracks which blocks are stored locally. Like Kubo,
 * `files.cp` only fetches the root block, and `refs -r` fetches every block
 * it walks.
 */
const createFetchingIpfs = () => {
  const root = 'bafy-root'
  const children = ['bafy-child-1', 'bafy-child-2']
  const local = new Set()
  const mfs = new Map()
  const ipfs = createMockIpfs()
  ipfs.files.cp = jest.fn(async (src, dst) => {
    if (src !== '/ipfs/' + root) throw new Error(`cannot get node from path "${src}"`)
    local.add(root)
    mfs.set(dst, root)
  })
  ipfs.refs = jest.fn(async function * (src, { recursive } = {}) {
    if (src !== '/ipfs/' + root) {
      yield { ref: '', err: `cannot get node from path "${src}"` }
      return
    }
    for (const child of recursive ? children : children.slice(0, 1)) {
      local.add(child)
      yield { ref: child, err: '' }
    }
  })
  const isFullyLocal = (dst) => mfs.get(dst) === root && [root, ...children].every((cid) => local.has(cid))
  return { ipfs, root, children, local, mfs, isFullyLocal }
}

it('with downloadAll, the whole tree is fetched and the item is added to the viewed folder (import-full-tree AC2)', async () => {
  const node = createFetchingIpfs()
  const store = createStore(node.ipfs, '/files/some/folder')
  store.doFilesFetch = jest.fn(() => Promise.resolve())

  const result = await store.doFilesAddPath('/files/some/folder', node.root, 'full.bin', { downloadAll: true })

  expect(result).toEqual([{ path: 'full.bin', size: 0 }])
  expect(node.ipfs.files.cp).toHaveBeenCalledWith('/ipfs/' + node.root, '/some/folder/full.bin')
  expect([...node.mfs.keys()]).toEqual(['/some/folder/full.bin'])
  // every block of the item is now stored locally
  expect(node.isFullyLocal('/some/folder/full.bin')).toBe(true)

  const state = store.getState()
  expect(state.files.pending).toEqual([])
  expect(state.files.failed).toEqual([])
  expect(state.files.finished.length).toBe(1)
  expect(state.files.finished[0].type).toBe(ACTIONS.ADD_BY_PATH)
  expect(store.doFilesFetch).toHaveBeenCalled()
})

it('without downloadAll (the default), the item is added lazily and its content is not downloaded (import-full-tree AC3)', async () => {
  const node = createFetchingIpfs()
  const store = createStore(node.ipfs, '/files/some/folder')
  store.doFilesFetch = jest.fn(() => Promise.resolve())

  const result = await store.doFilesAddPath('/files/some/folder', node.root, 'lazy.bin')

  expect(result).toEqual([{ path: 'lazy.bin', size: 0 }])
  expect(node.ipfs.files.cp).toHaveBeenCalledWith('/ipfs/' + node.root, '/some/folder/lazy.bin')
  expect(node.ipfs.refs).not.toHaveBeenCalled()
  // only the root block was fetched by the lazy copy
  expect([...node.local]).toEqual([node.root])
  expect(node.isFullyLocal('/some/folder/lazy.bin')).toBe(false)

  const state = store.getState()
  expect(state.files.pending).toEqual([])
  expect(state.files.failed).toEqual([])
  expect(state.files.finished.length).toBe(1)
})

it('a failed import with downloadAll is reported as failed, adds nothing, and the next import works (import-full-tree AC4)', async () => {
  const node = createFetchingIpfs()
  const store = createStore(node.ipfs, '/files')
  store.doFilesFetch = jest.fn(() => Promise.resolve())
  const missing = `/ipfs/${helloCid}/404`

  await expect(store.doFilesAddPath('/files', missing, '', { downloadAll: true }))
    .rejects.toThrow(`cannot get node from path "${missing}"`)

  let state = store.getState()
  expect(state.files.pending).toEqual([])
  expect(state.files.finished).toEqual([])
  expect(state.files.failed.length).toBe(1)
  expect(state.files.failed[0].type).toBe(ACTIONS.ADD_BY_PATH)
  expect(state.files.failed[0].init).toBe(missing)
  expect(state.files.failed[0].error.message).toBe(`cannot get node from path "${missing}"`)
  // nothing was added or downloaded, and the file list was still refreshed
  expect(node.mfs.size).toBe(0)
  expect(node.ipfs.refs).not.toHaveBeenCalled()
  expect(store.doFilesFetch).toHaveBeenCalledTimes(1)

  await store.doFilesAddPath('/files', node.root, 'ok.txt')

  state = store.getState()
  expect(state.files.pending).toEqual([])
  expect(state.files.finished.length).toBe(1)
  expect(state.files.finished[0].init).toBe(node.root)
  expect(state.files.failed.length).toBe(1)
  expect([...node.mfs.keys()]).toEqual(['/ok.txt'])
  expect(store.doFilesFetch).toHaveBeenCalledTimes(2)
})
