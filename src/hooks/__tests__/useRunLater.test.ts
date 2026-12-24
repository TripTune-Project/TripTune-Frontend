import { renderHook, act } from '@testing-library/react';
import useRunLater from '@/hooks/useRunLater';

describe('useRunLater', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('화면에 남아 있으면 시간이 지난 뒤 한 번 실행한다', () => {
    const run = jest.fn();
    const { result } = renderHook(() => useRunLater());
    act(() => result.current(run, 3000));

    act(() => jest.advanceTimersByTime(2999));
    expect(run).not.toHaveBeenCalled();
    act(() => jest.advanceTimersByTime(3001));
    expect(run).toHaveBeenCalledTimes(1);
  });

  it('그 전에 화면을 떠나면 실행하지 않는다', () => {
    const run = jest.fn();
    const { result, unmount } = renderHook(() => useRunLater());
    act(() => result.current(run, 3000));
    unmount();

    jest.advanceTimersByTime(3000);
    expect(run).not.toHaveBeenCalled();
  });
});
