import proj4 from 'proj4'

// EPSG:2326 with the EPSG:1825 HK1980-to-WGS84 transformation. proj4 uses position-vector rotation signs.
export const hongKongGrid = proj4(
  '+proj=tmerc +lat_0=22.3121333333333 +lon_0=114.178555555556 +k=1 +x_0=836694.05 +y_0=819069.8 +ellps=intl +towgs84=-162.619,-276.959,-161.764,0.067753,-2.243648,-1.158828,-1.094246 +units=m +no_defs',
  'WGS84',
)
