import { useEffect, useRef } from 'react';
import toast from 'react-hot-toast';

export interface QueueEvent {
  type: string;
  payload: any;
  timestamp: string;
}

export function useQueueRealtime(onEvent?: (event: QueueEvent) => void) {
  const onEventRef = useRef(onEvent);
  onEventRef.current = onEvent;

  useEffect(() => {
    const baseUrl = import.meta.env.VITE_API_URL || (import.meta.env.DEV ? 'http://localhost:3001' : '');
    const streamUrl = `${baseUrl}/api/queue/stream`;

    let eventSource: EventSource | null = null;
    let reconnectTimeout: any = null;

    function connect() {
      try {
        eventSource = new EventSource(streamUrl);

        eventSource.onopen = () => {
          // Connected
        };

        eventSource.onmessage = (e) => {
          try {
            const data: QueueEvent = JSON.parse(e.data);
            if (data && data.type !== 'CONNECTED') {
              if (onEventRef.current) {
                onEventRef.current(data);
              }
            }
          } catch {}
        };

        eventSource.onerror = () => {
          if (eventSource) {
            eventSource.close();
            eventSource = null;
          }
          // Reconnect after 3 seconds
          reconnectTimeout = setTimeout(connect, 3000);
        };
      } catch (err) {
        reconnectTimeout = setTimeout(connect, 5000);
      }
    }

    connect();

    return () => {
      if (reconnectTimeout) clearTimeout(reconnectTimeout);
      if (eventSource) {
        eventSource.close();
        eventSource = null;
      }
    };
  }, []);
}
