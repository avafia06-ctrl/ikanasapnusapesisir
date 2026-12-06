UPDATE outlets
   SET location = ST_GeomFromText('POINT(106.0525 -1.6238)', 4326, 'axis-order=long-lat'),
       coverage_area = ST_GeomFromText(
         'POLYGON((106.09 -1.58,105.93 -1.58,105.93 -1.78,106.09 -1.78,106.09 -1.58))',
         4326,
         'axis-order=long-lat'
       )
 WHERE outlet_id = 1;
