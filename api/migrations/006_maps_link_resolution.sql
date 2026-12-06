UPDATE outlets
   SET location = ST_GeomFromText('POINT(106.0525 -1.6238)', 4326, 'axis-order=long-lat')
 WHERE outlet_id = 1;
