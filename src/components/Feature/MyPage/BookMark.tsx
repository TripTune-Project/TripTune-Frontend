import React, { useEffect, useState } from 'react';
import Pagination from '@/components/Common/Pagination';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { useMyPageBookMarkList } from '@/hooks/useMyPage';
import { useMyPageBookMarkStore } from '@/store/myPageBookMarkStore';
import NoResultLayout from '@/components/Common/NoResult';
import locationIcon from '../../../../public/assets/images/여행지 탐색/홈화면/placeHome_mapIcon.png';
import bookmarkIcon from '../../../../public/assets/images/마이페이지/bookmarkIcon.png';
import styles from '@/styles/Mypage.module.css';
import DataLoading from '@/components/Common/DataLoading';
import { BookmarkPlace } from '@/types/myPage';
import { truncateText } from '@/utils';
import { BookMarkDeleteApi } from '@/apis/BookMark/bookMarkApi';
import Snackbar from '@mui/material/Snackbar';
import Alert from '@mui/material/Alert';

const BookMark = () => {
  const router = useRouter();
  const { currentPage, setCurrentPage } = useMyPageBookMarkStore();

  const [sort, setSort] = useState<'newest' | 'oldest' | 'name'>('newest');
  const [alertOpen, setAlertOpen] = useState<boolean>(false);
  const [alertMessage, setAlertMessage] = useState<string>('');
  
  const { data: myPageBookMarkData, isLoading, isFetching, refetch } = useMyPageBookMarkList(
    currentPage,
    sort
  );

  // 북마크가 줄어 보던 쪽이 없어지면 마지막 쪽으로 옮긴다 (빈 쪽에는 쪽 번호가 없어 돌아갈 수 없다)
  const totalPages = myPageBookMarkData?.data?.totalPages ?? 0;
  useEffect(() => {
    // 다시 조회하는 동안에는 캐시에 남은 예전 쪽수일 수 있어 기다린다
    if (!isFetching && totalPages && currentPage > totalPages)
      setCurrentPage(totalPages);
  }, [isFetching, totalPages, currentPage, setCurrentPage]);

  const handleDetailClick = (placeId: number) => {
    router.push(`/Travel/${placeId}`);
  };

  // 북마크 삭제 함수
  const handleDeleteBookmark = async (placeId: number, e: React.MouseEvent) => {
    e.stopPropagation(); // 부모 클릭 이벤트 방지
    try {
      await BookMarkDeleteApi(placeId);
      await refetch(); // 북마크 목록 새로고침
    } catch (error) {
      const message =
        error instanceof Error ? error.message : '북마크 삭제에 실패했습니다.';
      setAlertMessage(message);
      setAlertOpen(true);
    }
  };

  if (isLoading) {
    return (
      <div className={styles.listContainer}>
        <DataLoading />
      </div>
    );
  }

  const places: BookmarkPlace[] = myPageBookMarkData?.data?.content || [];

  const handlePageChange = (page: number) => {
    setCurrentPage(page);
    window.scrollTo(0, 0);
  };

  const handleSortChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    setSort(e.target.value as 'newest' | 'oldest' | 'name');
    setCurrentPage(1);
  };

  return (
    <div className={styles.listContainer}>
      <div className={styles.headerContainer}>
        <div className={styles.leftHeader}>
          <div className={styles.mypageTitle}>북마크</div>
          <div className={styles.totalCount}>
            전체
            <span className={styles.circleCount} >
              {myPageBookMarkData?.data?.totalElements ?? 0}
            </span>
          </div>
        </div>
        <div className={styles.rightHeader}>
          <select
            className={styles.orderSelect}
            value={sort}
            onChange={handleSortChange}
          >
            <option value='newest'>최신순</option>
            <option value='oldest'>오래된 순</option>
            <option value='name'>이름 순</option>
          </select>
        </div>
      </div>

      <div className={styles.bookmarkGrid}>
        {places && places.length > 0 ? (
          places.map((place) => (
            <div
              key={place.placeId}
              className={styles.bookmarkCard}
              onClick={() => handleDetailClick(place.placeId)}
            >
              {/* 북마크 아이콘 = 삭제 버튼 */}
              <div
                className={styles.bookmarkIconBox}
                onClick={(e) => handleDeleteBookmark(place.placeId, e)}
              >
                <Image src={bookmarkIcon} alt={'bookmarkIcon'} width={14} height={14} />
              </div>
              
              <div className={styles.imageContainer}>
                {place.thumbnailUrl ? (
                  <Image
                    src={place.thumbnailUrl}
                    alt={place.placeName}
                    width={95}
                    height={95}
                    className={styles.thumbnailImage}
                    priority
                  />
                ) : (
                  <div className={styles.noImage}>이미지 없음</div>
                )}
              </div>
              <div className={styles.placeInfo}>
                <div className={styles.placeName}>
                  {` ${truncateText(`${place.placeName}`, 21)}`}
                </div>
                <p className={styles.placeDetailAddress}>
                  <Image src={locationIcon} alt='장소' width={7} height={11} />
                  {` ${truncateText(`${place.address} ${place.detailAddress ?? ''}`, 21)}`}
                </p>
              </div>
            </div>
          ))
        ) : (
          <NoResultLayout />
        )}
      </div>

      {places && places.length > 0 && totalPages > 0 && (
        <Pagination
          total={totalPages * 5}
          currentPage={currentPage}
          pageSize={5}
          onPageChange={handlePageChange}
        />
      )}
      <Snackbar
        open={alertOpen}
        autoHideDuration={3000}
        onClose={() => setAlertOpen(false)}
        anchorOrigin={{ vertical: 'top', horizontal: 'center' }}
      >
        <Alert
          onClose={() => setAlertOpen(false)}
          severity='error'
          sx={{ width: '100%' }}
        >
          {alertMessage}
        </Alert>
      </Snackbar>
    </div>
  );
};

export default BookMark;
