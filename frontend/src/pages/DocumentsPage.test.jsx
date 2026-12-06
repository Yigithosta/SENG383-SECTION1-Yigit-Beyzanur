
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import {
  installFakeBackend,
  storeTokenFor,
  USERS,
} from '../test/fakeBackend.js';

import { renderApp } from '../test/renderApp.jsx';

const PAGE = '/children/1/documents';
const API = '/api/children/1/documents';

const SAMPLE_DOCUMENT = {
  id: 1,
  childId: 1,
  originalName: 'gelisim-raporu.pdf',
  mimeType: 'application/pdf',
  sizeBytes: 2048,
  createdAt: '2026-12-06 10:00:00',
  uploadedBy: {
    id: USERS.parent.id,
    name: USERS.parent.name,
  },
};

function json(status, body) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  };
}

function openAs(
  user,
  initialDocuments = [],
  overrides = {}
) {
  let documents = [...initialDocuments];

  const fetchMock = installFakeBackend({
    [`GET ${API}`]: () =>
      json(200, documents),

    [`POST ${API}`]: (req) => {
      const file = req.body.get('file');

      const document = {
        id: documents.length + 1,
        childId: 1,
        originalName: file.name,
        mimeType: file.type,
        sizeBytes: file.size,
        createdAt: '2026-12-06 10:00:00',
        uploadedBy: {
          id: req.user.id,
          name: req.user.name,
        },
      };

      documents = [...documents, document];

      return json(201, { document });
    },

    ...overrides,
  });

  storeTokenFor(user);
  renderApp(PAGE);

  return fetchMock;
}

function uploadCalls(fetchMock) {
  return fetchMock.mock.calls.filter(
    ([path, init]) =>
      path === API && init?.method === 'POST'
  );
}

describe('DocumentsPage (M6)', () => {
  it('shows the documents tab for a parent', async () => {
    openAs(USERS.parent);

    expect(
      await screen.findByRole('link', {
        name: 'Belgeler',
      })
    ).toBeInTheDocument();

    expect(
      await screen.findByRole('heading', {
        name: 'Belge yükle',
      })
    ).toBeInTheDocument();
  });

  it('shows an empty documents list', async () => {
    openAs(USERS.parent);

    expect(
      await screen.findByText(
        'Henüz yüklenmiş belge yok.'
      )
    ).toBeInTheDocument();
  });

  it('lists document metadata and download controls', async () => {
    openAs(USERS.parent, [SAMPLE_DOCUMENT]);

    const row = await screen.findByTestId(
      'document-row'
    );

    expect(row).toHaveTextContent(
      'gelisim-raporu.pdf'
    );

    expect(row).toHaveTextContent('PDF');
    expect(row).toHaveTextContent('2.0 KB');
    expect(row).toHaveTextContent(USERS.parent.name);
    expect(row).toHaveTextContent('6.12.2026');

    expect(
      within(row).getByRole('button', {
        name: 'gelisim-raporu.pdf indir',
      })
    ).toBeInTheDocument();

    expect(
      within(row).getByRole('button', {
        name: 'gelisim-raporu.pdf görüntüle',
      })
    ).toBeInTheDocument();
  });

  it.each([
    ['rapor.pdf', 'application/pdf'],
    ['etkinlik.png', 'image/png'],
    ['foto.jpg', 'image/jpeg'],
  ])('uploads %s using FormData', async (name, type) => {
    const fetchMock = openAs(USERS.parent);
    const user = userEvent.setup();

    const file = new File(
      ['synthetic test content'],
      name,
      { type }
    );

    await user.upload(
      await screen.findByTestId('document-file'),
      file
    );

    await user.click(
      screen.getByTestId('document-upload')
    );

    expect(
      await screen.findByText(
        'Belge başarıyla yüklendi.'
      )
    ).toBeInTheDocument();

    await waitFor(() => {
      expect(
        screen.getByTestId('document-row')
      ).toHaveTextContent(name);
    });

    const calls = uploadCalls(fetchMock);

    expect(calls).toHaveLength(1);
    expect(calls[0][1].body).toBeInstanceOf(FormData);
    expect(calls[0][1].body.get('file').name).toBe(name);

    expect(
      calls[0][1].headers['Content-Type']
    ).toBeUndefined();

    expect(
      calls[0][1].headers.Authorization
    ).toBe(`Bearer token-${USERS.parent.id}`);
  });

  it('rejects upload without a selected file', async () => {
    const fetchMock = openAs(USERS.parent);

    await userEvent.click(
      await screen.findByTestId('document-upload')
    );

    expect(
      await screen.findByRole('alert')
    ).toHaveTextContent(
      'Lütfen bir dosya seçin.'
    );

    expect(uploadCalls(fetchMock)).toHaveLength(0);
  });

  it('rejects unsupported file types', async () => {
    const fetchMock = openAs(USERS.parent);

    const user = userEvent.setup({
      applyAccept: false,
    });

    const file = new File(
      ['test'],
      'invalid.txt',
      { type: 'text/plain' }
    );

    await user.upload(
      await screen.findByTestId('document-file'),
      file
    );

    await user.click(
      screen.getByTestId('document-upload')
    );

    expect(
      await screen.findByRole('alert')
    ).toHaveTextContent(
      'Yalnızca PDF, PNG ve JPEG'
    );

    expect(uploadCalls(fetchMock)).toHaveLength(0);
  });

  it('rejects files larger than 10 MB', async () => {
    const fetchMock = openAs(USERS.parent);

    const file = new File(
      [new Uint8Array(10 * 1024 * 1024 + 1)],
      'large.pdf',
      { type: 'application/pdf' }
    );

    await userEvent.upload(
      await screen.findByTestId('document-file'),
      file
    );

    await userEvent.click(
      screen.getByTestId('document-upload')
    );

    expect(
      await screen.findByRole('alert')
    ).toHaveTextContent(
      'Dosya boyutu en fazla 10 MB olabilir.'
    );

    expect(uploadCalls(fetchMock)).toHaveLength(0);
  });

  it('allows a linked specialist to upload documents', async () => {
    openAs(USERS.teacher);

    const file = new File(
      ['synthetic content'],
      'uzman-raporu.pdf',
      { type: 'application/pdf' }
    );

    await userEvent.upload(
      await screen.findByTestId('document-file'),
      file
    );

    await userEvent.click(
      screen.getByTestId('document-upload')
    );

    expect(
      await screen.findByText(
        'Belge başarıyla yüklendi.'
      )
    ).toBeInTheDocument();

    expect(
      await screen.findByTestId('document-row')
    ).toHaveTextContent(USERS.teacher.name);
  });

  it('does not allow children to access documents', async () => {
    const fetchMock = openAs(USERS.child);

    await waitFor(() => {
      expect(window.location.pathname).not.toBe(PAGE);
    });

    expect(
      screen.queryByTestId('document-upload')
    ).not.toBeInTheDocument();

    expect(
      fetchMock.mock.calls.some(
        ([path]) => path === API
      )
    ).toBe(false);
  });

  it('blocks access for an unlinked specialist', async () => {
    const fetchMock = openAs(USERS.doctor);

    expect(
      await screen.findByText(
        'Bu çocuğun bilgilerine erişim izniniz yok.'
      )
    ).toBeInTheDocument();

    expect(
      screen.queryByTestId('document-upload')
    ).not.toBeInTheDocument();

    expect(
      fetchMock.mock.calls.some(
        ([path]) => path === API
      )
    ).toBe(false);
  });

  it('shows an upload error returned by the backend', async () => {
    openAs(USERS.parent, [], {
      [`POST ${API}`]: () =>
        json(400, {
          error: {
            code: 'INVALID_FILE',
            message: 'Geçersiz dosya içeriği.',
          },
        }),
    });

    const file = new File(
      ['invalid content'],
      'invalid.pdf',
      { type: 'application/pdf' }
    );

    await userEvent.upload(
      await screen.findByTestId('document-file'),
      file
    );

    await userEvent.click(
      screen.getByTestId('document-upload')
    );

    expect(
      await screen.findByRole('alert')
    ).toHaveTextContent(
      'Geçersiz dosya içeriği.'
    );
  });
});

describe('M6 document download and preview', () => {
  const DOWNLOAD_API = `${API}/1/download`;

  it('downloads a document using authenticated Blob response', async () => {
    const blob = new Blob(
      ['synthetic PDF content'],
      { type: 'application/pdf' }
    );

    const fetchMock = openAs(
      USERS.parent,
      [SAMPLE_DOCUMENT],
      {
        [`GET ${DOWNLOAD_API}`]: () => ({
          ok: true,
          status: 200,
          blob: async () => blob,
        }),
      }
    );

    const createUrl = vi
      .spyOn(URL, 'createObjectURL')
      .mockReturnValue('blob:test-download');

    const revokeUrl = vi
      .spyOn(URL, 'revokeObjectURL')
      .mockImplementation(() => {});

    const click = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => {});

    try {
      await userEvent.click(
        await screen.findByRole('button', {
          name: 'gelisim-raporu.pdf indir',
        })
      );

      await waitFor(() => {
        expect(click).toHaveBeenCalledTimes(1);
      });

      expect(createUrl).toHaveBeenCalledWith(blob);

      const call = fetchMock.mock.calls.find(
        ([path]) => path === DOWNLOAD_API
      );

      expect(call[1].headers.Authorization)
        .toBe(`Bearer token-${USERS.parent.id}`);

      await waitFor(() => {
        expect(revokeUrl)
          .toHaveBeenCalledWith('blob:test-download');
      }, { timeout: 2500 });
    } finally {
      createUrl.mockRestore();
      revokeUrl.mockRestore();
      click.mockRestore();
    }
  });

  it('opens and closes a PDF preview', async () => {
    const blob = new Blob(
      ['synthetic PDF content'],
      { type: 'application/pdf' }
    );

    openAs(USERS.parent, [SAMPLE_DOCUMENT], {
      [`GET ${DOWNLOAD_API}`]: () => ({
        ok: true,
        status: 200,
        blob: async () => blob,
      }),
    });

    const createUrl = vi
      .spyOn(URL, 'createObjectURL')
      .mockReturnValue('blob:test-preview');

    const revokeUrl = vi
      .spyOn(URL, 'revokeObjectURL')
      .mockImplementation(() => {});

    try {
      await userEvent.click(
        await screen.findByRole('button', {
          name: 'gelisim-raporu.pdf görüntüle',
        })
      );

      const preview = await screen.findByTitle(
        'gelisim-raporu.pdf'
      );

      expect(preview).toHaveAttribute(
        'src',
        'blob:test-preview'
      );

      await userEvent.click(
        screen.getByRole('button', {
          name: 'Önizlemeyi kapat',
        })
      );

      expect(
        screen.queryByTitle('gelisim-raporu.pdf')
      ).not.toBeInTheDocument();

      expect(revokeUrl)
        .toHaveBeenCalledWith('blob:test-preview');
    } finally {
      createUrl.mockRestore();
      revokeUrl.mockRestore();
    }
  });

  it('shows an error when document download fails', async () => {
    openAs(USERS.parent, [SAMPLE_DOCUMENT], {
      [`GET ${DOWNLOAD_API}`]: () =>
        json(404, {
          error: {
            code: 'FILE_NOT_FOUND',
            message: 'Belge bulunamadı.',
          },
        }),
    });

    await userEvent.click(
      await screen.findByRole('button', {
        name: 'gelisim-raporu.pdf indir',
      })
    );

    expect(
      await screen.findByRole('alert')
    ).toHaveTextContent('Belge bulunamadı.');
  });
});
