/* global it, expect, beforeAll */
import React from 'react'
import { jest } from '@jest/globals'
import { render, screen, fireEvent } from '@testing-library/react'
import '@testing-library/jest-dom'
import i18n from 'i18next'
import ICU from 'i18next-icu'
import { I18nextProvider, initReactI18next } from 'react-i18next'
import AddByPathModal from './AddByPathModal.js'
import filesEn from '../../../../public/locales/en/files.json'
import appEn from '../../../../public/locales/en/app.json'

// `is-ipfs` is ESM-only and can't be loaded by jest here; path validation is
// not what these tests are about, so accept any non-empty path.
jest.mock('../../../lib/ipfs-path.js', () => ({
  isValidIpfsPath: (path) => path !== '',
  normalizeToPath: (path) => path.startsWith('/') ? path : `/ipfs/${path}`
}))
// webpack resolves these `.js` imports to the `.tsx` icons; jest doesn't
jest.mock('../../../icons/StrokeDecentralization.js', () => jest.requireActual('../../../icons/StrokeDecentralization.tsx'), { virtual: true })
jest.mock('../../../icons/GlyphSmallTick.js', () => jest.requireActual('../../../icons/GlyphSmallTick.tsx'), { virtual: true })

const testI18n = i18n.createInstance()

beforeAll(async () => {
  await testI18n.use(ICU).use(initReactI18next).init({
    lng: 'en',
    fallbackLng: 'en',
    ns: ['files', 'app'],
    defaultNS: 'files',
    resources: { en: { files: filesEn, app: appEn } },
    interpolation: { escapeValue: false }
  })
})

const cid = 'bafkqac3imvwgy3zao5xxe3de'

const renderModal = (props = {}) => render(
  <I18nextProvider i18n={testI18n}>
    <AddByPathModal onCancel={jest.fn()} onSubmit={jest.fn()} {...props} />
  </I18nextProvider>
)

const downloadAllCheckbox = () => screen.getByRole('checkbox', { name: filesEn.addByPathModal.downloadAll })

const fillPath = (value) => fireEvent.change(screen.getByPlaceholderText(filesEn.addByPathModal.importPathPlaceholder), {
  target: { name: 'path', value }
})

it('offers an option to download all of the content now, unchecked by default (import-full-tree AC1)', () => {
  renderModal()

  const checkbox = downloadAllCheckbox()
  expect(checkbox).toBeInTheDocument()
  expect(checkbox).not.toBeChecked()
  expect(screen.getByTestId('add-by-path-download-all')).toHaveTextContent(filesEn.addByPathModal.downloadAll)
})

it('submits with downloadAll off unless the option is checked (import-full-tree AC1)', () => {
  const onSubmit = jest.fn()
  renderModal({ onSubmit })

  fillPath(cid)
  fireEvent.click(screen.getByRole('button', { name: appEn.actions.import }))
  expect(onSubmit).toHaveBeenLastCalledWith('/ipfs/' + cid, '', { downloadAll: false })

  fireEvent.click(downloadAllCheckbox())
  expect(downloadAllCheckbox()).toBeChecked()
  fireEvent.click(screen.getByRole('button', { name: appEn.actions.import }))
  expect(onSubmit).toHaveBeenLastCalledWith('/ipfs/' + cid, '', { downloadAll: true })
  expect(onSubmit).toHaveBeenCalledTimes(2)
})

it('starts unchecked again every time the dialog is opened (import-full-tree AC1)', () => {
  const first = renderModal()
  fireEvent.click(downloadAllCheckbox())
  expect(downloadAllCheckbox()).toBeChecked()
  // the dialog is unmounted when it closes and mounted again when reopened
  first.unmount()

  renderModal()
  expect(downloadAllCheckbox()).not.toBeChecked()
})
