import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { readApiResponse, requestApi } from '../lib/browserApi.js';

export function useBackendStatus({ apiBase, apiKey, onNotice }) {
  const [apiHealth, setApiHealth] = useState('checking');
  const [apiHealthDetail, setApiHealthDetail] = useState('');
  const [apiAuthRequired, setApiAuthRequired] = useState(false);
  const request = useRef(null);
  const scheduledCheck = useRef();
  const notice = useRef(onNotice);
  useLayoutEffect(() => {
    notice.current = onNotice;
  });

  useLayoutEffect(() => {
    setApiHealth('checking');
    setApiHealthDetail('');
    setApiAuthRequired(false);
    return () => request.current?.abort();
  }, [apiBase, apiKey]);

  const checkConnection = useCallback(
    async ({ notify = false } = {}) => {
      window.clearTimeout(scheduledCheck.current);
      request.current?.abort();
      const controller = new AbortController();
      request.current = controller;
      setApiHealth('checking');
      try {
        const response = await requestApi(
          '/api/health',
          { signal: controller.signal },
          {
            apiBase,
            apiKey,
          },
        );
        const data = await readApiResponse(response, '后端服务');
        if (!data.ok) throw new Error(data.error || '后端没有返回可用状态');
        if (controller.signal.aborted) return;
        setApiHealth('ok');
        setApiAuthRequired(data.authRequired === true);
        setApiHealthDetail(data.authRequired === true ? '该后端要求访问密钥' : '');
        if (notify)
          notice.current(
            data.authRequired === true ? '后端连接成功，但它要求访问密钥。' : '后端连接成功。',
            'success',
            { popup: true, title: '连接正常' },
          );
      } catch (error) {
        if (controller.signal.aborted) return;
        setApiHealth('error');
        setApiHealthDetail(error.message);
        if (notify) notice.current(`后端连接失败：${error.message}`, 'error');
      } finally {
        if (request.current === controller) request.current = null;
      }
    },
    [apiBase, apiKey],
  );

  useEffect(() => {
    // Avoid probing on every keystroke while editing the access key.
    scheduledCheck.current = window.setTimeout(() => {
      void checkConnection();
    }, 350);
    return () => window.clearTimeout(scheduledCheck.current);
  }, [checkConnection]);

  return {
    apiHealth,
    apiHealthDetail,
    apiAuthRequired,
    checkConnection,
  };
}
