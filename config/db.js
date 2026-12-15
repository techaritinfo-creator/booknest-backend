
import mongoose from 'mongoose'
import { GridFSBucket } from 'mongodb'

let gridFSBucket

const connectDB = async () => {
  try {
    const connection = await mongoose.connect(process.env.MONGO_URI)

    console.log(`MongoDB Connected: ${connection.connection.host}`)

    gridFSBucket = new GridFSBucket(connection.connection.db, {
      bucketName: 'identityDocuments'
    })

    console.log('Identity Document GridFS initialized')
  } catch (error) {
    console.error('MongoDB Connection Error:', error.message)
    process.exit(1)
  }
}

export const getGridFSBucket = () => {
  if (!gridFSBucket) {
    throw new Error('GridFS is not initialized')
  }

  return gridFSBucket
}

export default connectDB
