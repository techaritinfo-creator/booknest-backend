
import Property from '../models/Property.js'
import Pricing from '../models/Pricing.js'

// Create Property
export const createProperty = async (req, res) => {
  try {
    const existingProperty = await Property.findOne()

    if (existingProperty) {
      return res.status(400).json({
        success: false,
        message: 'Property already exists.'
      })
    }

    const property = await Property.create(req.body)

    res.status(201).json({
      success: true,
      message: 'Property created successfully.',
      data: property
    })
  } catch (error) {
    console.error('Create Property Error:', error)

    res.status(500).json({
      success: false,
      message: error.message
    })
  }
}

// Get Property
export const getProperty = async (req, res) => {
  try {
    const property = await Property.findOne()

    res.status(200).json({
      success: true,
      data: property
    })
  } catch (error) {
    console.error('Get Property Error:', error)

    res.status(500).json({
      success: false,
      message: error.message
    })
  }
}

// Update Property
export const updateProperty = async (req, res) => {
  try {
    const existingProperty = await Property.findOne()

    if (!existingProperty) {
      return res.status(404).json({
        success: false,
        message: 'Property not found'
      })
    }

    const oldBaseOccupancy = Number(existingProperty.baseOccupancy)
    const oldBasePrice = Number(existingProperty.basePrice)

    const newBaseOccupancy = Number(
      req.body.baseOccupancy ?? oldBaseOccupancy
    )

    const newBasePrice = Number(
      req.body.basePrice ?? oldBasePrice
    )

    const property = await Property.findByIdAndUpdate(
      existingProperty._id,
      req.body,
      {
        new: true,
        runValidators: true
      }
    )

    const basePricingChanged =
      oldBaseOccupancy !== newBaseOccupancy ||
      oldBasePrice !== newBasePrice

    if (basePricingChanged) {
      let pricing = await Pricing.findOne({
        propertyId: property._id
      })

      if (!pricing) {
        pricing = await Pricing.create({
          propertyId: property._id,
          standardRates: [],
          calendarPrices: []
        })
      }

      // Update standard weekday rates for Base Occupancy
      for (let person = 1; person <= newBaseOccupancy; person++) {
        let row = pricing.standardRates.find(
          item => Number(item.persons) === person
        )

        if (!row) {
          row = {
            persons: person,
            mon: newBasePrice,
            tue: newBasePrice,
            wed: newBasePrice,
            thu: newBasePrice,
            fri: newBasePrice,
            sat: newBasePrice,
            sun: newBasePrice
          }

          pricing.standardRates.push(row)
        } else {
          row.mon = newBasePrice
          row.tue = newBasePrice
          row.wed = newBasePrice
          row.thu = newBasePrice
          row.fri = newBasePrice
          row.sat = newBasePrice
          row.sun = newBasePrice
        }
      }

      // Update calendar prices for the next one year
      const today = new Date()

      const start = new Date(Date.UTC(
        today.getUTCFullYear(),
        today.getUTCMonth(),
        today.getUTCDate()
      ))

      const end = new Date(Date.UTC(
        start.getUTCFullYear() + 1,
        start.getUTCMonth(),
        start.getUTCDate()
      ))

      for (
        let date = new Date(start);
        date <= end;
        date.setUTCDate(date.getUTCDate() + 1)
      ) {
        const dateKey = date.toISOString().slice(0, 10)

        let dateEntry = pricing.calendarPrices.find(
          item => item.date === dateKey
        )

        if (!dateEntry) {
          dateEntry = {
            date: dateKey,
            rates: []
          }

          pricing.calendarPrices.push(dateEntry)
        }

        for (let person = 1; person <= newBaseOccupancy; person++) {
          let rate = dateEntry.rates.find(
            item => Number(item.persons) === person
          )

          if (!rate) {
            dateEntry.rates.push({
              persons: person,
              amount: newBasePrice,
              pricingType: 'standard'
            })
          } else {
            rate.amount = newBasePrice
            rate.pricingType = 'standard'
          }
        }
      }

      await pricing.save()

      console.log('BASE PRICE SYNCED:', {
        baseOccupancy: newBaseOccupancy,
        basePrice: newBasePrice,
        calendarDates: pricing.calendarPrices.length
      })
    }

    res.status(200).json({
      success: true,
      message: basePricingChanged
        ? 'Property updated and calendar base prices synchronized successfully.'
        : 'Property updated successfully.',
      data: property
    })
  } catch (error) {
    console.error('Update Property Error:', error)

    res.status(500).json({
      success: false,
      message: error.message
    })
  }
}
