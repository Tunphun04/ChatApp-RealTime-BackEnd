const joi = require(`joi`)

const registerSchema = joi.object({
username: joi.string().alphanum().min(3).max(30).required(),
password: joi.string().required().min(6),
rePassword: joi.string().required().min(6)
})
const loginSchema = joi.object({
    username: joi.string().required(),
    password: joi.string().required()
})

module.exports = {registerSchema, loginSchema}