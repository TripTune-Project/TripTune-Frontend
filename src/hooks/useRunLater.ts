import { useCallback, useEffect, useState } from 'react';

/**
 * 안내를 보여 주고 몇 초 뒤 페이지를 옮길 때 쓰는 훅
 * 그 전에 사용자가 화면을 떠나면 취소한다 (남은 타이머가 옮겨 간 페이지에서 다시 끌어내지 않도록)
 *
 * @returns (실행할 함수, 지연 시간(ms))을 받아 예약하는 함수
 */
const useRunLater = () => {
  const [task, setTask] = useState<{ run: () => void; delay: number }>();

  useEffect(() => {
    if (!task) return;
    const timer = setTimeout(task.run, task.delay);
    return () => clearTimeout(timer);
  }, [task]);

  return useCallback(
    (run: () => void, delay: number) => setTask({ run, delay }),
    []
  );
};

export default useRunLater;
