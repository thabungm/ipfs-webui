/* global it, expect, beforeAll */
import React from 'react'
import { jest } from '@jest/globals'
import { render, screen, act } from '@testing-library/react'
import '@testing-library/jest-dom'
import i18n from 'i18next'
import ICU from 'i18next-icu'
import { composeBundlesRaw } from 'redux-bundler'
import { FileImportStatus } from './FileImportStatus.js'
import createFilesBundle from '../../bundles/files/index.js'
import filesEn from '../../../public/locales/en/files.json'

const testI18n = i18n.createInstance()

beforeAll(async () => {
  await testI18n.use(ICU).init({
    lng: 'en',
    fallbackLng: 'en',
    ns: ['files'],
    defaultNS: 'files',
    resources: { en: { files: filesEn } },
    interpolation: { escapeValue: false }
  })
})

const createStore = (ipfs) => {
  const store = composeBundlesRaw(
    {
      name: 'ipfs',
      getExtraArgs: () => ({ getIpfs: () => ipfs }),
      selectIpfsConnected: () => true,
      selectIpfsReady: () => true
    },
    { name: 'mockRoutesBundle', selectRouteInfo: () => ({ url: '/files' }) },
    createFilesBundle()
  )()
  // the real list refresh needs more of the RPC API than this test provides
  store.doFilesFetch = jest.fn(() => Promise.resolve())
  return store
}

const panel = (store) => (
  <FileImportStatus
    filesFinished={store.selectFilesFinished()}
    filesPending={store.selectFilesPending()}
    filesErrors={store.selectFilesErrors()}
    doFilesClear={store.doFilesClear}
    t={testI18n.getFixedT('en', 'files')} />
)

const title = (container) => container.querySelector('.fileImportStatusButton > span')

it('the import panel shows a failed full import with its path and error, then counts the next import on its own (import-full-tree AC4)', async () => {
  const okCid = 'bafkqac3imvwgy3zao5xxe3de'
  const missing = `/ipfs/${okCid}/404`
  const error = `cannot get node from path "${missing}"`
  let fail
  const ipfs = {
    files: {
      cp: jest.fn((src) => src === missing
        ? new Promise((resolve, reject) => { fail = () => reject(new Error(error)) })
        : Promise.resolve())
    },
    refs: jest.fn(async function * () {})
  }
  const store = createStore(ipfs)

  // an import with the option on, still running
  const failing = store.doFilesAddPath('/files', missing, '', { downloadAll: true })
  await act(async () => {})
  const { container, rerender } = render(panel(store))
  expect(title(container)).toHaveTextContent('Importing 1 item')

  // the node can't resolve the path
  fail()
  await act(async () => { await expect(failing).rejects.toThrow(error) })
  rerender(panel(store))

  expect(title(container)).toHaveTextContent(/^Failed to import 1 item$/)
  expect(title(container)).not.toHaveTextContent(/Importing/)
  expect(container.querySelector('.fileImportStatusError')).toBeInTheDocument()
  expect(screen.getByText(missing)).toHaveClass('fileImportStatusName')
  expect(screen.getByText(error)).toHaveClass('dark-red')
  expect(ipfs.refs).not.toHaveBeenCalled()
  expect(store.selectFilesFinished()).toEqual([])
  expect(store.selectFilesPending()).toEqual([])

  // the next import works and is counted on its own
  await act(async () => { await store.doFilesAddPath('/files', okCid, 'ok.txt') })
  rerender(panel(store))

  expect(title(container)).toHaveTextContent(/^Imported 1 item$/)
  expect(container.querySelector('.fileImportStatusError')).not.toBeInTheDocument()
  expect(screen.getByText('ok.txt')).toHaveClass('fileImportStatusName')
  expect(store.selectFilesPending()).toEqual([])
  expect(store.doFilesFetch).toHaveBeenCalledTimes(2)
})
