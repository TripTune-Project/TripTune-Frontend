import { useTravelStore } from '@/store/scheduleStore';
import {
  addTravelRoute,
  deleteTravelRoute,
  fetchTravelRoute,
  updateTravelRouteOrder,
} from '@/apis/Schedule/locationRouteApi';
import { fetchScheduleDetail } from '@/apis/Schedule/scheduleApi';
import { ApiError } from '@/apis/api';
import { Route } from '@/types/scheduleType';

jest.mock('@/apis/Schedule/locationRouteApi', () => ({
  fetchTravelRoute: jest.fn(),
  addTravelRoute: jest.fn(),
  deleteTravelRoute: jest.fn(),
  updateTravelRouteOrder: jest.fn(),
}));
jest.mock('@/apis/Schedule/scheduleApi', () => ({
  fetchScheduleDetail: jest.fn(),
}));
jest.mock('@/apis/Login/refreshApi', () => ({ refreshApi: jest.fn() }));

const route = (
  routeId: number,
  placeId: number,
  routeOrder: number
): Route => ({
  routeId,
  placeId,
  routeOrder,
  country: '',
  city: '',
  district: '',
  address: '',
  longitude: placeId,
  latitude: placeId,
  placeName: `p${placeId}`,
  thumbnailUrl: null,
});

// 서버 여행 루트: 2페이지, 같은 장소(1)가 두 번 들어 있다 (내 일정 담기)
const mockServerRoutes = (routeVersion: number) =>
  (fetchTravelRoute as jest.Mock).mockImplementation(async (_id, page) => ({
    success: true,
    data: {
      routeVersion,
      totalPages: 2,
      content:
        page === 1 ? [route(10, 1, 1), route(20, 2, 2)] : [route(30, 1, 3)],
    },
  }));

const routeIds = () =>
  useTravelStore.getState().travelRoute.map((r) => r.routeId);

describe('여행 루트 클릭 이벤트', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useTravelStore.getState().resetTravelRoute();
    mockServerRoutes(3);
  });
  afterEach(() => jest.useRealTimers());

  it('전체 페이지를 불러오고 같은 장소도 그대로 두며 routeVersion을 저장한다', async () => {
    await useTravelStore.getState().loadRoutes(1);
    expect(routeIds()).toEqual([10, 20, 30]);
    expect(useTravelStore.getState().routeVersion).toBe(3);
  });

  it('추가는 현재 routeVersion으로 요청하고 서버 루트를 다시 불러온다', async () => {
    await useTravelStore.getState().loadRoutes(1);
    (addTravelRoute as jest.Mock).mockResolvedValue({
      success: true,
      data: { routeVersion: 4 },
    });
    mockServerRoutes(4);
    let markerUpdates = 0;
    const unsubscribe = useTravelStore.subscribe((state, prev) => {
      if (state.addedPlaces !== prev.addedPlaces) markerUpdates++;
    });

    await useTravelStore.getState().addRoute(1, 99);
    unsubscribe();
    expect(addTravelRoute).toHaveBeenCalledWith(1, 3, 99);
    // 지도는 마커 목록이 바뀔 때마다 움직이므로, 다시 불러온 뒤 한 번만 바꾼다
    expect(markerUpdates).toBe(1);
    expect(useTravelStore.getState().routeVersion).toBe(4);
  });

  it('놓는 순간 현재 순서 전체를 orderedRouteIds로 보낸다', async () => {
    await useTravelStore.getState().loadRoutes(1);
    (updateTravelRouteOrder as jest.Mock).mockResolvedValue({
      success: true,
      data: { routeVersion: 4 },
    });

    useTravelStore.getState().onMovePlace(2, 0); // 30을 맨 앞으로
    await useTravelStore.getState().saveRouteOrder(1);
    expect(updateTravelRouteOrder).toHaveBeenCalledWith(1, 3, [30, 10, 20]);
  });

  it('409 버전 충돌이면 메시지를 남기고 최신 루트로 되돌린다', async () => {
    await useTravelStore.getState().loadRoutes(1);
    (deleteTravelRoute as jest.Mock).mockRejectedValue(
      new ApiError('데이터가 변경되었습니다. 최신 정보를 확인해주세요.', 409)
    );
    mockServerRoutes(5);

    await useTravelStore.getState().deleteRoute(1, 20);
    expect(useTravelStore.getState().routeError?.message).toBe(
      '데이터가 변경되었습니다. 최신 정보를 확인해주세요.'
    );
    expect(routeIds()).toEqual([10, 20, 30]);
    expect(useTravelStore.getState().routeVersion).toBe(5);
  });

  it('[-]는 같은 장소의 루트를 모두 삭제한다', async () => {
    await useTravelStore.getState().loadRoutes(1);
    (deleteTravelRoute as jest.Mock).mockResolvedValue({
      success: true,
      data: { routeVersion: 4 },
    });

    await useTravelStore.getState().deletePlaceRoutes(1, 1);
    expect(
      (deleteTravelRoute as jest.Mock).mock.calls.map((call) => call[1])
    ).toEqual([10, 30]);
    // 재조회 결과를 못 쓰는 때(여기서는 예전 version)에도 검색 목록의 [-]와 지도 마커가 남지 않는다
    expect(
      useTravelStore.getState().addedPlaces.map(({ placeId }) => placeId)
    ).toEqual([2]);
  });

  it('먼저 보낸 조회가 늦게 도착해도 예전 루트·version으로 덮어쓰지 않는다', async () => {
    mockServerRoutes(5);
    await useTravelStore.getState().loadRoutes(1);
    (fetchTravelRoute as jest.Mock).mockResolvedValue({
      success: true,
      data: { routeVersion: 4, totalPages: 1, content: [route(10, 1, 1)] },
    });

    await useTravelStore.getState().loadRoutes(1);
    expect(routeIds()).toEqual([10, 20, 30]);
    expect(useTravelStore.getState().routeVersion).toBe(5);
  });

  it('내 요청 응답 전에 온 루트 이벤트는 건너뛰고 응답 후 1번만 재조회한다', async () => {
    await useTravelStore.getState().loadRoutes(1);
    let respond: (value: unknown) => void = () => {};
    (addTravelRoute as jest.Mock).mockReturnValue(
      new Promise((resolve) => (respond = resolve))
    );
    mockServerRoutes(4);
    (fetchTravelRoute as jest.Mock).mockClear();

    const adding = useTravelStore.getState().addRoute(1, 99);
    await useTravelStore.getState().onRouteEvent(1, 4); // HTTP 응답보다 먼저 온 이벤트
    expect(fetchTravelRoute).not.toHaveBeenCalled();

    respond({ success: true, data: { routeVersion: 4 } });
    await adding;
    await useTravelStore.getState().onRouteEvent(1, 4); // 응답 뒤에 온 같은 이벤트
    expect(fetchTravelRoute).toHaveBeenCalledTimes(2); // 재조회 1번 (2페이지)
  });

  it('드래그 중 온 루트 이벤트는 옮기던 순서를 덮지 않고, 저장은 예전 version으로 보낸다', async () => {
    const store = useTravelStore.getState();
    await store.loadRoutes(1);
    (updateTravelRouteOrder as jest.Mock).mockRejectedValue(
      new ApiError('여행 루트가 변경되었습니다.', 409)
    );

    store.startDrag();
    store.onMovePlace(2, 0); // 30을 맨 앞으로
    mockServerRoutes(4); // 다른 참석자의 변경
    await store.onRouteEvent(1, 4);
    expect(routeIds()).toEqual([30, 10, 20]);

    // react-dnd는 놓을 때 drop → end 순서로 부른다
    const saving = store.saveRouteOrder(1);
    await store.endDrag(1, true);
    await saving;
    expect(updateTravelRouteOrder).toHaveBeenCalledWith(1, 3, [30, 10, 20]);
    expect(useTravelStore.getState().routeError?.message).toBe(
      '여행 루트가 변경되었습니다.'
    );
    expect(useTravelStore.getState().routeVersion).toBe(4);
  });

  it('드래그 중 내 삭제가 끝나면 지운 카드만 빼고, 옮긴 순서를 새 version으로 저장한다', async () => {
    const store = useTravelStore.getState();
    await store.loadRoutes(1);
    let respond: (value: unknown) => void = () => {};
    const waitForRespond = () => new Promise((resolve) => (respond = resolve));
    (deleteTravelRoute as jest.Mock).mockImplementation(waitForRespond);
    (updateTravelRouteOrder as jest.Mock).mockImplementation(waitForRespond);

    const deleting = store.deleteRoute(1, 10);
    store.startDrag(); // 삭제 응답이 오기 전에 다음 카드를 끈다
    store.onMovePlace(2, 0); // 30을 맨 앞으로
    (fetchTravelRoute as jest.Mock).mockResolvedValue({
      success: true,
      data: {
        routeVersion: 4,
        totalPages: 1,
        content: [route(20, 2, 1), route(30, 1, 2)],
      },
    });
    respond({ success: true, data: { routeVersion: 4 } });
    await deleting;
    expect(routeIds()).toEqual([30, 20]);

    const saving = store.saveRouteOrder(1);
    await store.endDrag(1, true);
    expect(updateTravelRouteOrder).toHaveBeenCalledWith(1, 4, [30, 20]);
    expect(routeIds()).toEqual([30, 20]); // 저장 응답 전에도 놓은 자리 그대로다
    respond({ success: true, data: { routeVersion: 5 } });
    await saving;
  });

  it('내 삭제가 끝나면 재조회를 기다리지 않고 지운 카드를 빼서, 그사이 놓아도 저장된다', async () => {
    const store = useTravelStore.getState();
    await store.loadRoutes(1);
    (deleteTravelRoute as jest.Mock).mockResolvedValue({
      success: true,
      data: { routeVersion: 4 },
    });
    (updateTravelRouteOrder as jest.Mock).mockResolvedValue({
      success: true,
      data: { routeVersion: 5 },
    });
    let reloading: () => void = () => {};
    const reloadStarted = new Promise<void>((resolve) => (reloading = resolve));
    (fetchTravelRoute as jest.Mock).mockImplementation(() => {
      reloading();
      return new Promise(() => {}); // 재조회가 끝나지 않은 상태
    });

    store.deleteRoute(1, 10);
    store.startDrag();
    store.onMovePlace(2, 0); // 30을 맨 앞으로
    await reloadStarted;
    expect(routeIds()).toEqual([30, 20]);
    await store.endDrag(1, false); // 밖에 놓아도 지운 카드가 돌아오지 않는다
    expect(routeIds()).toEqual([20, 30]);

    store.startDrag();
    store.onMovePlace(1, 0);
    store.saveRouteOrder(1);
    expect(updateTravelRouteOrder).toHaveBeenCalledWith(1, 4, [30, 20]);
  });

  it('드래그 중 내 추가가 끝나면 새 카드는 뒤에 붙이고, 밖에 놓으면 서버 순서로 되돌린다', async () => {
    const store = useTravelStore.getState();
    await store.loadRoutes(1);
    let respond: (value: unknown) => void = () => {};
    (addTravelRoute as jest.Mock).mockReturnValue(
      new Promise((resolve) => (respond = resolve))
    );
    (fetchTravelRoute as jest.Mock).mockResolvedValue({
      success: true,
      data: {
        routeVersion: 4,
        totalPages: 1,
        content: [
          route(10, 1, 1),
          route(20, 2, 2),
          route(30, 1, 3),
          route(40, 4, 4),
        ],
      },
    });

    const adding = store.addRoute(1, 4);
    store.startDrag();
    store.onMovePlace(2, 0);
    respond({ success: true, data: { routeVersion: 4 } });
    await adding;
    expect(routeIds()).toEqual([30, 10, 20, 40]);

    await store.endDrag(1, false);
    expect(routeIds()).toEqual([10, 20, 30, 40]);
  });

  it('드래그 중 편집 권한이 없어지면 목록에 놓아도 순서를 되돌린다', async () => {
    const store = useTravelStore.getState();
    await store.loadRoutes(1);

    store.startDrag();
    store.onMovePlace(2, 0);
    store.setCanEdit(false);
    await store.saveRouteOrder(1);
    await store.endDrag(1, true);
    expect(updateTravelRouteOrder).not.toHaveBeenCalled();
    expect(routeIds()).toEqual([10, 20, 30]);
  });

  it('드래그 중에 나갔다 와도 루트를 다시 불러온다', async () => {
    const store = useTravelStore.getState();
    await store.loadRoutes(1);
    store.startDrag();
    store.resetTravelRoute();

    await store.loadRoutes(1);
    expect(routeIds()).toEqual([10, 20, 30]);
  });

  it('밖에 놓으면 순서를 되돌리고, 드래그 중 온 변경을 그때 반영한다', async () => {
    const store = useTravelStore.getState();
    await store.loadRoutes(1);

    store.startDrag();
    store.onMovePlace(2, 0);
    await store.endDrag(1, false);
    expect(routeIds()).toEqual([10, 20, 30]);
    expect(useTravelStore.getState().routeVersion).toBe(3);

    store.startDrag();
    mockServerRoutes(4);
    await store.onRouteEvent(1, 4);
    expect(useTravelStore.getState().routeVersion).toBe(3);
    await store.endDrag(1, false);
    expect(useTravelStore.getState().routeVersion).toBe(4);
  });

  it('나눠 받는 사이에 순서가 바뀌면 처음부터 다시 받는다', async () => {
    const page = (routeVersion: number, content: Route[]) => ({
      success: true,
      data: { routeVersion, totalPages: 2, content },
    });
    (fetchTravelRoute as jest.Mock)
      .mockResolvedValueOnce(page(3, [route(10, 1, 1), route(20, 2, 2)]))
      // 여기서 다른 참석자가 30을 맨 앞으로 옮겼다
      .mockResolvedValueOnce(page(4, [route(20, 2, 3)]))
      .mockResolvedValueOnce(page(4, [route(30, 1, 1), route(10, 1, 2)]))
      .mockResolvedValueOnce(page(4, [route(20, 2, 3)]));

    await useTravelStore.getState().loadRoutes(1);
    expect(routeIds()).toEqual([30, 10, 20]);
    expect(useTravelStore.getState().routeVersion).toBe(4);
  });

  it('[+]/[-]를 빠르게 두 번 누르면 한 번만 요청한다', async () => {
    jest.useFakeTimers();
    const store = useTravelStore.getState();
    await store.loadRoutes(1);
    (deleteTravelRoute as jest.Mock).mockResolvedValue({
      success: true,
      data: { routeVersion: 4 },
    });
    mockServerRoutes(4);

    const deleting = store.deletePlaceRoutes(1, 2);
    store.deletePlaceRoutes(1, 2); // 응답 전
    await deleting;
    store.addRoute(1, 2); // 응답이 빨라 버튼이 [+]로 바뀐 뒤
    expect(deleteTravelRoute).toHaveBeenCalledTimes(1);
    expect(addTravelRoute).not.toHaveBeenCalled();

    await jest.advanceTimersByTimeAsync(500);
    (addTravelRoute as jest.Mock).mockReturnValueOnce(new Promise(() => {}));
    store.addRoute(1, 2);
    expect(addTravelRoute).toHaveBeenCalledTimes(1);

    await jest.advanceTimersByTimeAsync(600);
    store.addRoute(1, 2); // 0.5초가 지났어도 응답 전
    expect(addTravelRoute).toHaveBeenCalledTimes(1);
  });

  it('[-]로 같은 장소를 지우는 중에 페이지를 떠나도 나머지까지 지운다', async () => {
    const store = useTravelStore.getState();
    await store.loadRoutes(1);
    (deleteTravelRoute as jest.Mock).mockImplementation(
      async (_scheduleId, _routeId, routeVersion) => ({
        success: true,
        data: { routeVersion: routeVersion + 1 },
      })
    );

    store.deletePlaceRoutes(1, 1);
    store.resetTravelRoute();
    await new Promise((resolve) => setTimeout(resolve));
    expect((deleteTravelRoute as jest.Mock).mock.calls).toEqual([
      [1, 10, 3],
      [1, 30, 4],
    ]);
  });

  it('페이지를 떠난 뒤에 온 응답은 다음에 연 일정에 섞이지 않는다', async () => {
    const store = useTravelStore.getState();
    let failAdding: (error: Error) => void = () => {};
    (addTravelRoute as jest.Mock).mockReturnValue(
      new Promise((_, reject) => (failAdding = reject))
    );
    let respondRoutes: () => void = () => {};
    (fetchTravelRoute as jest.Mock).mockReturnValue(
      new Promise((resolve) => {
        respondRoutes = () =>
          resolve({
            success: true,
            data: { routeVersion: 9, totalPages: 1, content: [route(1, 1, 1)] },
          });
      })
    );
    let respondDetail: (response: object) => void = () => {};
    (fetchScheduleDetail as jest.Mock).mockReturnValue(
      new Promise((resolve) => (respondDetail = resolve))
    );
    store.addRoute(1, 99);
    store.loadRoutes(1);
    store.fetchScheduleDetailById('1', 1);
    store.resetTravelRoute(); // 일정 1을 떠난다

    mockServerRoutes(3);
    await store.onRouteEvent(2, 3); // 일정 1의 요청이 남아 있어도 일정 2의 이벤트는 처리한다
    failAdding(new Error('여행 루트가 변경되었습니다.'));
    respondRoutes();
    respondDetail({ success: true, data: { scheduleName: '일정 1' } });
    await new Promise((resolve) => setTimeout(resolve));
    expect(useTravelStore.getState().scheduleDetail).toEqual({});
    expect(routeIds()).toEqual([10, 20, 30]);
    expect(useTravelStore.getState().routeVersion).toBe(3);
    expect(useTravelStore.getState().routeError).toBeNull();
    expect(fetchTravelRoute).toHaveBeenLastCalledWith(2, 2);
  });

  it('편집 권한이 없으면 요청하지 않는다', async () => {
    useTravelStore.getState().setCanEdit(false);
    await useTravelStore.getState().addRoute(1, 99);
    expect(addTravelRoute).not.toHaveBeenCalled();
    expect(useTravelStore.getState().editDeniedAt).toBeGreaterThan(0);
  });
});
