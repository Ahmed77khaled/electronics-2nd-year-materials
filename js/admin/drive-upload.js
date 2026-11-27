(function (root) {
  'use strict';

  const scope = 'https://www.googleapis.com/auth/drive.file';
  const config = root.APP_CONFIG?.driveUpload;
  let loading;

  function load(url) {
    return new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = url;
      script.onload = resolve;
      script.onerror = reject;
      document.head.append(script);
    });
  }

  function prepare() {
    return loading ||= Promise.all([
      root.google?.accounts?.oauth2 || load('https://accounts.google.com/gsi/client'),
      root.gapi || load('https://apis.google.com/js/api.js')
    ]).then(() => new Promise((resolve, reject) => {
      root.gapi.load('picker', { callback: resolve, onerror: reject, timeout: 10000, ontimeout: reject });
    })).catch(error => {
      loading = null;
      throw error;
    });
  }

  function upload(parent, onComplete, onError, onCancel) {
    const oauth = root.google.accounts.oauth2;
    const picker = root.google.picker;
    oauth.initTokenClient({
      client_id: config.clientId,
      scope,
      error_callback: onError,
      callback(token) {
        if (!token.access_token || !oauth.hasGrantedAllScopes(token, scope)) return onError();
        async function handleSelection(result) {
          if (result.action === picker.Action.CANCEL) return onCancel();
          if (result.action !== picker.Action.PICKED) return;
          try {
            const docs = result.docs || [];
            const id = docs[0]?.id;
            if (docs.length !== 1 || !/^[\w-]{10,150}$/.test(id || '')) throw new Error();
            const response = await fetch(`https://www.googleapis.com/drive/v3/files/${id}?fields=id,name,mimeType,parents,resourceKey&supportsAllDrives=true`, {
              headers: { Authorization: `Bearer ${token.access_token}` },
              signal: AbortSignal.timeout(15000)
            });
            if (!response.ok) throw new Error();
            const file = await response.json();
            if (file.id !== id || file.mimeType !== 'application/pdf' || !file.parents?.includes(parent)) throw new Error();
            const key = /^[\w-]{1,150}$/.test(file.resourceKey || '') ? `?resourcekey=${file.resourceKey}` : '';
            onComplete({ title: [...file.name.trim()].slice(0, 180).join(''), url: `https://drive.google.com/file/d/${id}/view${key}` });
          } catch {
            onError();
          }
        }

        try {
          const view = new picker.DocsUploadView().setParent(parent);
          view.setMimeTypes('application/pdf');
          new picker.PickerBuilder().setAppId(config.projectNumber)
            .setDeveloperKey(config.pickerKey).setOAuthToken(token.access_token)
            .setOrigin(location.origin).setLocale('ar').addView(view)
            .setCallback(handleSelection).build().setVisible(true);
        } catch {
          onError();
        }
      }
    }).requestAccessToken();
  }

  root.AdminDriveUpload = {
    configured: Boolean(config?.clientId && config.projectNumber && config.pickerKey),
    prepare,
    upload
  };
})(window);
